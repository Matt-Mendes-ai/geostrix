#!/bin/bash
# TASKS.csv #4092 (Linux beta) - GeoStrix's .deb after-install script. It is electron-builder's own (node_modules/app-builder-lib/templates/linux/after-install.tpl,
# 26.15.3) with two changes, both about the Chromium sandbox:
#
# 1. How chrome-sandbox is set. electron-builder decides with `unshare --user true` run as ROOT, which works everywhere (root may always create a user namespace), so it never
#    made chrome-sandbox setuid, and a machine that refuses user namespaces to ordinary users had no working sandbox at all. On Ubuntu 24.04 (AppArmor limits user namespaces) an
#    ordinary user can create one but gets no capabilities inside it, which the sandbox then trips over (credentials.cc: Permission denied). Here exactly one path is made to work:
#      a. the AppArmor profile (Ubuntu 24.04+) is installed and loaded: it lets this program use user namespaces; chrome-sandbox stays 0755
#      b. else an ordinary user (nobody) can really build the namespaces the sandbox needs (user + mount + net + pid, with capabilities inside): chrome-sandbox stays 0755
#      c. else chrome-sandbox is made setuid root (4755)
# 2. Case c needs one more thing. Chromium tries the user-namespace sandbox FIRST and, where the namespace can be created but is useless, dies instead of falling back to the
#    setuid helper. The switch that skips it (--disable-namespace-sandbox) is read before the program's own code runs, so it has to be on the command line: in case c the command
#    /usr/bin/geostrix is the small launcher geostrix-launcher (shipped beside the program, build.linux.extraFiles) that adds it. In cases a and b it is the program itself, as electron-builder does.
#    Linux linux-ci-6 showed both halves: the switch set from main.js did not help, the same switch on the command line did.
# The desktop entry is rewritten (below) to run `geostrix`, so it goes through the same command. electron-builder fills in the program and product names when it packages (a lodash template: the braced
# dollar forms below), so the shell itself uses plain $name only.

# --- the AppArmor profile (Ubuntu 24+): first check the version of AppArmor running on the device supports it (22.04's does not support abi/4.0: then it is skipped)
profile_ok=0
if apparmor_status --enabled > /dev/null 2>&1; then
  APPARMOR_PROFILE_SOURCE='/opt/${sanitizedProductName}/resources/apparmor-profile'
  APPARMOR_PROFILE_TARGET='/etc/apparmor.d/${executable}'
  if apparmor_parser --skip-kernel-load --debug "$APPARMOR_PROFILE_SOURCE" > /dev/null 2>&1; then
    cp -f "$APPARMOR_PROFILE_SOURCE" "$APPARMOR_PROFILE_TARGET"
    profile_ok=1

    # Updating the current AppArmor profile is not possible and probably not meaningful in a chroot'ed environment.
    if ! { [ -x '/usr/bin/ischroot' ] && /usr/bin/ischroot; } && hash apparmor_parser 2>/dev/null; then
      # Extra flags taken from dh_apparmor:
      # > By using '-W -T' we ensure that any abstraction updates are also pulled in.
      apparmor_parser --replace --write-cache --skip-read-cache "$APPARMOR_PROFILE_TARGET" || profile_ok=0
    fi
  else
    echo "Skipping the installation of the AppArmor profile as this version of AppArmor does not seem to support the bundled profile"
  fi
fi

# --- the sandbox helper: 0755 when the profile or a plain user namespace does the work, 4755 (setuid root) when neither can
sandbox='/opt/${sanitizedProductName}/chrome-sandbox'
chmod 0755 "$sandbox" || true
target='/opt/${sanitizedProductName}/${executable}'
if [ "$profile_ok" != 1 ]; then
    ns_ok=0
    if hash setpriv 2>/dev/null && hash unshare 2>/dev/null; then
        # as nobody (65534): a user namespace AND, inside it, a mount, a net and a pid namespace (each needs a capability the namespace must grant)
        if setpriv --reuid=65534 --regid=65534 --clear-groups unshare --user --map-root-user --mount --net --pid --fork true > /dev/null 2>&1; then
            ns_ok=1
        fi
    fi
    if [ "$ns_ok" != 1 ]; then
        chmod 4755 "$sandbox" || true
        chmod 0755 '/opt/${sanitizedProductName}/${executable}-launcher' || true
        target='/opt/${sanitizedProductName}/${executable}-launcher'
        echo "GeoStrix: user namespaces are not usable here for ordinary users, so chrome-sandbox was made setuid root and the command starts GeoStrix without the namespace sandbox."
    fi
fi

# --- the command /usr/bin/${executable}: the program, or (case c) its launcher. Both candidates are dropped first, so an upgrade that changes the case leaves no stale one.
if type update-alternatives >/dev/null 2>&1; then
    # Remove previous link if it doesn't use update-alternatives
    if [ -L '/usr/bin/${executable}' -a -e '/usr/bin/${executable}' -a "`readlink '/usr/bin/${executable}'`" != '/etc/alternatives/${executable}' ]; then
        rm -f '/usr/bin/${executable}'
    fi
    update-alternatives --remove '${executable}' '/opt/${sanitizedProductName}/${executable}' > /dev/null 2>&1 || true
    update-alternatives --remove '${executable}' '/opt/${sanitizedProductName}/${executable}-launcher' > /dev/null 2>&1 || true
    update-alternatives --install '/usr/bin/${executable}' '${executable}' "$target" 100 || ln -sf "$target" '/usr/bin/${executable}'
else
    ln -sf "$target" '/usr/bin/${executable}'
fi

# --- the desktop entry. electron-builder writes Exec=/opt/<product>/<program> %U (the program by its absolute path, with no way to change it in the configuration: it refuses
# desktop.entry.Exec), so opening GeoStrix from the application menu would skip the launcher and, where the launcher is needed, crash (linux-ci-7). The command is made
# the entry's Exec in every case: `geostrix` resolves to /usr/bin/geostrix, which is the program or its launcher as decided above. dpkg owns this file and puts the original
# back on every upgrade, when this script runs again.
desktop='/usr/share/applications/${executable}.desktop'
if [ -f "$desktop" ]; then
    sed -i 's|^Exec=/opt/${sanitizedProductName}/${executable}\([[:space:]]\)|Exec=${executable}\1|' "$desktop" || true
fi

if hash update-mime-database 2>/dev/null; then
    update-mime-database /usr/share/mime || true
fi

if hash update-desktop-database 2>/dev/null; then
    update-desktop-database /usr/share/applications || true
fi

#!/bin/bash
# TASKS.csv #4092 (Linux beta) - GeoStrix's .deb after-install script. It is electron-builder's own (node_modules/app-builder-lib/templates/linux/after-install.tpl,
# 26.15.3) with ONE change: how chrome-sandbox is set. electron-builder decides with `unshare --user true` run as ROOT, which works everywhere (root may always create
# a user namespace), so it never made chrome-sandbox setuid, and a machine that refuses user namespaces to ordinary users had no working sandbox at all. And on Ubuntu
# 24.04 (AppArmor limits user namespaces) an ordinary user can create one but gets no capabilities inside it, which the sandbox then trips over (credentials.cc: Permission denied).
# Here, exactly one sandbox path is made to work, in this order:
#   1. the AppArmor profile (Ubuntu 24.04+) is installed and loaded: it lets this program use user namespaces; chrome-sandbox stays 0755
#   2. else an ordinary user (nobody) can really build the namespaces the sandbox needs (user + mount + net + pid, with capabilities inside): chrome-sandbox stays 0755
#   3. else chrome-sandbox is made setuid root (4755): the sandbox then needs no user namespace at all
# electron-builder fills in the program and product names when it packages (a lodash template: the braced dollar forms below), so the shell itself uses plain $name only.

if type update-alternatives >/dev/null 2>&1; then
    # Remove previous link if it doesn't use update-alternatives
    if [ -L '/usr/bin/${executable}' -a -e '/usr/bin/${executable}' -a "`readlink '/usr/bin/${executable}'`" != '/etc/alternatives/${executable}' ]; then
        rm -f '/usr/bin/${executable}'
    fi
    update-alternatives --install '/usr/bin/${executable}' '${executable}' '/opt/${sanitizedProductName}/${executable}' 100 || ln -sf '/opt/${sanitizedProductName}/${executable}' '/usr/bin/${executable}'
else
    ln -sf '/opt/${sanitizedProductName}/${executable}' '/usr/bin/${executable}'
fi

if hash update-mime-database 2>/dev/null; then
    update-mime-database /usr/share/mime || true
fi

if hash update-desktop-database 2>/dev/null; then
    update-desktop-database /usr/share/applications || true
fi

# Install apparmor profile. (Ubuntu 24+)
# First check if the version of AppArmor running on the device supports our profile.
# This is in order to keep backwards compatibility with Ubuntu 22.04 which does not support abi/4.0.
# In that case, we just skip installing the profile.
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

# The sandbox helper: 0755 when the profile or a plain user namespace does the work, 4755 (setuid root) when neither can.
sandbox='/opt/${sanitizedProductName}/chrome-sandbox'
chmod 0755 "$sandbox" || true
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
        echo "GeoStrix: user namespaces are not usable here for ordinary users, so chrome-sandbox was made setuid root."
    fi
fi

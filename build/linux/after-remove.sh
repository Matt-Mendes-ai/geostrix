#!/bin/bash
# TASKS.csv #4092 (Linux beta) - GeoStrix's .deb after-remove script: electron-builder's own (templates/linux/after-remove.tpl, 26.15.3) with one change. The command
# /usr/bin/geostrix is registered with update-alternatives as EITHER the program or its launcher (build/linux/after-install.sh), and --remove needs the registered path,
# so both are removed; otherwise a machine that used the launcher would keep a dangling /usr/bin/geostrix after an uninstall. (The launcher file itself is part of the package,
# so dpkg removes it.) electron-builder fills in the braced names when it packages; the shell uses plain $name only.

# Delete the link to the binary
# update-alternatives --remove <name> <path>: 'path' must be the registered alternative binary,
# not the generic symlink - see https://man7.org/linux/man-pages/man1/update-alternatives.1.html
if type update-alternatives >/dev/null 2>&1; then
    update-alternatives --remove '${executable}' '/opt/${sanitizedProductName}/${executable}' > /dev/null 2>&1 || true
    update-alternatives --remove '${executable}' '/opt/${sanitizedProductName}/${executable}-launcher' > /dev/null 2>&1 || true
else
    rm -f '/usr/bin/${executable}'
fi

APPARMOR_PROFILE_DEST='/etc/apparmor.d/${executable}'

# Remove and unload apparmor profile.
if [ -f "$APPARMOR_PROFILE_DEST" ]; then
  # Unload the profile from the running kernel before deleting the file so the
  # policy is not left enforced until the next reboot.  Mirror the chroot guard
  # used in the after-install script - live AppArmor operations are not
  # meaningful inside a chroot.
  # https://wiki.debian.org/AppArmor/HowToUse
  if apparmor_status --enabled > /dev/null 2>&1; then
    if ! { [ -x '/usr/bin/ischroot' ] && /usr/bin/ischroot; } && hash apparmor_parser 2>/dev/null; then
      apparmor_parser --remove "$APPARMOR_PROFILE_DEST" || true
    fi
  fi
  rm -f "$APPARMOR_PROFILE_DEST"
fi

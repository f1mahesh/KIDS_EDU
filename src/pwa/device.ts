type DeviceInfo = Pick<Navigator, 'userAgent' | 'platform' | 'maxTouchPoints'> & {
  userAgentData?: { mobile?: boolean; platform?: string };
};

export function isIOS(device: DeviceInfo) {
  // iPadOS can identify itself as a Mac when requesting desktop sites.
  return /iPad|iPhone|iPod/i.test(device.userAgent) ||
    (device.platform === 'MacIntel' && device.maxTouchPoints > 1);
}

export function isMobileDevice(device: DeviceInfo) {
  const { userAgent, userAgentData, maxTouchPoints } = device;
  if (isIOS(device) || userAgentData?.mobile || /\bMobile\b|Windows Phone/i.test(userAgent)) return true;
  // Android tablets can omit the Mobile token. Touch alone includes laptops.
  return maxTouchPoints > 0 && (userAgentData?.platform === 'Android' || /Android/i.test(userAgent));
}

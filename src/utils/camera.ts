export type CameraFacing = 'environment' | 'user';

export async function openCamera(devices: MediaDevices, facing: CameraFacing, allowFallback: boolean) {
  if (!devices.getSupportedConstraints().facingMode) {
    if (!allowFallback) throw new Error('This browser cannot select a camera.');
    return devices.getUserMedia({ video: true, audio: false });
  }
  try {
    return await devices.getUserMedia({ video: { facingMode: { exact: facing } }, audio: false });
  } catch (error) {
    const name = error instanceof Error ? error.name : '';
    if (allowFallback && (name === 'OverconstrainedError' || name === 'NotFoundError')) {
      return devices.getUserMedia({ video: true, audio: false });
    }
    throw error;
  }
}

export function cameraErrorMessage(error: unknown) {
  const name = error instanceof Error ? error.name : '';
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'Camera permission was denied. Allow camera access in your browser and device settings, then retry.';
    case 'NotFoundError':
      return 'No camera was found. Connect a camera or enter the pass code below.';
    case 'OverconstrainedError':
      return 'That camera is unavailable. Start the camera again or enter the pass code below.';
    case 'NotReadableError':
    case 'AbortError':
      return 'The camera could not start. Close other apps using it, then retry.';
    default:
      return error instanceof Error && name === 'Error'
        ? error.message
        : 'Camera unavailable. Retry or enter the pass code below.';
  }
}

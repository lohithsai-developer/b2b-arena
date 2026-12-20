export function createScanLatch() {
  let lastToken = '';
  let emptyFrames = 0;
  return (token?: string) => {
    if (!token) {
      if (++emptyFrames >= 3) lastToken = '';
      return false;
    }
    emptyFrames = 0;
    if (token === lastToken) return false;
    lastToken = token;
    return true;
  };
}

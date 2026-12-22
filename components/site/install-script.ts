/** Runs before the app starts: the browser can offer to install before React is listening, and offers only once. */
export const KEEP_INSTALL_PROMPT =
  "addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.edgetimeInstall=e;dispatchEvent(new Event('edgetime-install'))})"

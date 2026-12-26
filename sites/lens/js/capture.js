// Two quicker ways to bring a screen in: a picture of an open window, and a screenshot
// shared from another app on a phone. Neither leaves the device.

/** One still picture of a window or tab that the visitor picks in the browser's own list. */
export async function captureWindow() {
  const controller = globalThis.CaptureController ? new CaptureController() : undefined;
  const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false, controller });
  try {
    try { controller?.setFocusBehavior("no-focus-change"); } catch { /* not a tab or window */ }
    const video = Object.assign(document.createElement("video"), { srcObject: stream, muted: true });
    await video.play();
    await new Promise((resolve) => (video.requestVideoFrameCallback ? video.requestVideoFrameCallback(resolve) : setTimeout(resolve, 300)));
    const canvas = Object.assign(document.createElement("canvas"), { width: video.videoWidth, height: video.videoHeight });
    canvas.getContext("2d").drawImage(video, 0, 0);
    return await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  } finally {
    for (const track of stream.getTracks()) track.stop();
  }
}

export const canCapture = () => Boolean(navigator.mediaDevices?.getDisplayMedia) && matchMedia("(hover: hover)").matches;

/** Register the worker that receives a shared picture, and hand over one that is waiting. */
export async function receiveShared(open) {
  if (!("serviceWorker" in navigator)) return;
  await navigator.serviceWorker.register("share-worker.js").catch(() => null);
  const address = new URL(location.href);
  if (!address.searchParams.has("shared")) return;
  address.searchParams.delete("shared");
  history.replaceState(null, "", address);
  const worker = (await navigator.serviceWorker.ready).active;
  const channel = new MessageChannel();
  channel.port1.onmessage = ({ data }) => { if (data) open(data); };
  worker.postMessage("give", [channel.port2]);
}

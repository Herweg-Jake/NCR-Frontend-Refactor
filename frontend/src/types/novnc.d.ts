declare module '@novnc/novnc/lib/rfb.js' {
  export default class RFB {
    constructor(container: HTMLElement, url: string, options?: any);
    scaleViewport: boolean;
    resizeSession: boolean;
    showDotCursor: boolean;
    clipboardPasteFrom: boolean;
    viewOnly: boolean;
    disconnect(): void;
    sendCtrlAltDel(): void;
    addEventListener(event: string, handler: Function): void;
    removeEventListener(event: string, handler: Function): void;
  }
}
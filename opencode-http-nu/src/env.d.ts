// Minimal Electron ambient types for main(ctx) so we do not pull Electron's
// binary package into node_modules; OpenCode Desktop supplies `electron` at runtime.
declare module "electron" {
  export interface NativeImage {
    toJPEG(quality: number): Buffer
    toPNG(): Buffer
  }

  export interface WebContents {
    loadURL(url: string): Promise<void>
    reload(): void
    focus(): void
    insertCSS(css: string): Promise<string>
    removeInsertedCSS(key: string): Promise<void>
    setWindowOpenHandler(
      handler: (details: { readonly url: string }) => { readonly action: "allow" | "deny" },
    ): void
    on(event: "did-finish-load" | "destroyed", listener: () => void): this
    on(
      event: "did-fail-load",
      listener: (_event: unknown, errorCode: number, errorDescription: string) => void,
    ): this
    isDestroyed(): boolean
    close(): void
  }

  export class WebContentsView {
    constructor(options?: {
      readonly webPreferences?: {
        readonly contextIsolation?: boolean
        readonly nodeIntegration?: boolean
        readonly sandbox?: boolean
      }
    })
    readonly webContents: WebContents
    setBackgroundColor(color: string): void
  }

  export interface BrowserWindow {
    readonly id: number
    isDestroyed(): boolean
  }

  export const shell: {
    openExternal(url: string): Promise<void>
  }
}

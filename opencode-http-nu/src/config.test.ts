import { describe, expect, test } from "bun:test"
import { httpNuArgs, panelUrl, parseConfig } from "./config"

describe("parseConfig", () => {
  test("applies sane defaults and normalizes fields", () => {
    const cfg = parseConfig({ title: "Honeycomb Hub", script: "/tmp/server.nu" })
    expect(cfg.title).toBe("Honeycomb Hub")
    expect(cfg.namespace).toBe("honeycomb-hub")
    expect(cfg.httpNu).toBe("http-nu")
    expect(cfg.datastar).toBe(true)
    expect(cfg.watch).toBe(true)
    expect(cfg.services).toBe(false)
    expect(cfg.pill).toBe(true)
    expect(cfg.tools).toBe(true)
    expect(cfg.path).toBe("/")
  })

  test("preserves cross.stream store, topic, includePaths, and env", () => {
    const cfg = parseConfig({
      title: "Panel",
      script: "/tmp/app.nu",
      store: "/tmp/xs-store",
      services: true,
      topic: "ui.handler",
      includePaths: ["/tmp/lib"],
      env: { FOO: "bar", IGNORED: 123 as unknown as string },
      url: "http://127.0.0.1:8791///",
      path: "dashboard",
    })
    expect(cfg.store).toBe("/tmp/xs-store")
    expect(cfg.services).toBe(true)
    expect(cfg.topic).toBe("ui.handler")
    expect(cfg.includePaths).toEqual(["/tmp/lib"])
    expect(cfg.env).toEqual({ FOO: "bar" })
    expect(cfg.url).toBe("http://127.0.0.1:8791")
    expect(cfg.path).toBe("/dashboard")
  })
})

describe("httpNuArgs", () => {
  test("builds full http-nu CLI flags for Datastar + watch + cross.stream", () => {
    const cfg = parseConfig({
      script: "/tmp/app.nu",
      store: "/tmp/store",
      services: true,
      includePaths: ["/tmp/mods"],
    })
    expect(httpNuArgs(cfg, "127.0.0.1:9999")).toEqual([
      "--log-format",
      "jsonl",
      "--datastar",
      "--watch",
      "--store",
      "/tmp/store",
      "--services",
      "-I",
      "/tmp/mods",
      "127.0.0.1:9999",
      "/tmp/app.nu",
    ])
  })

  test("omits script when running from a cross.stream topic", () => {
    const cfg = parseConfig({
      datastar: true,
      watch: false,
      store: "/tmp/store",
      topic: "ui.app",
    })
    expect(httpNuArgs(cfg, "127.0.0.1:9999")).toEqual([
      "--log-format",
      "jsonl",
      "--datastar",
      "--store",
      "/tmp/store",
      "--topic",
      "ui.app",
      "127.0.0.1:9999",
    ])
  })
})

describe("panelUrl", () => {
  test("attaches dir and optional session query parameters", () => {
    expect(
      panelUrl("http://127.0.0.1:8791", { path: "/", directory: "/home/u/repo", sessionId: "s1" }),
    ).toBe("http://127.0.0.1:8791/?dir=%2Fhome%2Fu%2Frepo&session=s1")

    expect(panelUrl("http://127.0.0.1:8791/", { path: "panel", directory: "/tmp/a b" })).toBe(
      "http://127.0.0.1:8791/panel?dir=%2Ftmp%2Fa+b",
    )
  })
})

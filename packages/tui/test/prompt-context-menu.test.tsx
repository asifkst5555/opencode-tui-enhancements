/** @jsxImportSource @opentui/solid */
import type { Renderable } from "@opentui/core"
import { MouseButtons } from "@opentui/core/testing"
import { expect, test } from "bun:test"
import { takeDraft } from "../src/component/prompt/draft-stash"
import type { ClipboardService } from "../src/context/clipboard"
import { createAppFixture } from "./fixture/app"
import { agent, model, session } from "./fixture/local"
import { directory, json } from "./fixture/tui-client"

const MouseButton = MouseButtons

function findRenderableById(root: Renderable, id: string): Renderable | undefined {
  if (root.id === id) return root
  for (const child of root.getChildren()) {
    const found = findRenderableById(child, id)
    if (found) return found
  }
  return undefined
}

async function promptApp(options: { clipboard?: ClipboardService; onPrompt?: (body: unknown) => void } = {}) {
  const sessionID = `ses_ctx_${crypto.randomUUID()}`
  takeDraft(undefined)
  const setup = await createAppFixture({
    args: { sessionID },
    clipboard: options.clipboard,
    fetch: async (url, request) => {
      const location = { directory }
      if (url.pathname === "/api/agent") return json({ location, data: [agent("build")] })
      if (url.pathname === "/api/model") return json({ location, data: [model("Context Model")] })
      if (url.pathname === `/api/session/${sessionID}`) return json({ data: session(sessionID) })
      if (url.pathname.endsWith("/message") || url.pathname.endsWith("/inbox")) return json({ data: [], cursor: {} })
      if (url.pathname.endsWith("/prompt")) {
        options.onPrompt?.(await request.json())
        return json({ data: {} })
      }
    },
  })
  await setup.ready
  await setup.waitForFrame((frame) => frame.includes("Context Model"))
  return setup
}

async function typeAndFindPromptRow(setup: Awaited<ReturnType<typeof promptApp>>, text: string) {
  await setup.mockInput.typeText(text)
  await setup.waitFor(() => setup.renderer.currentFocusedEditor?.plainText === text)
  const frame = await setup.waitForFrame((f) => f.includes(text))
  const lines = frame.split("\n")
  const promptRow = lines.findIndex((l) => l.includes(text))
  expect(promptRow).toBeGreaterThan(0)
  return promptRow
}

async function openContextMenuAt(setup: Awaited<ReturnType<typeof promptApp>>, x: number, y: number) {
  await setup.mockMouse.click(x, y, MouseButton.RIGHT)
  await setup.waitForFrame((f) => f.includes("Paste"))
  const menu = findRenderableById(setup.renderer.root, "prompt-context-menu")
  expect(menu).toBeDefined()
  return menu!
}

test("right-click opens the menu without submitting the prompt", async () => {
  let submitted = false
  await using setup = await promptApp({
    onPrompt: () => {
      submitted = true
    },
  })
  const promptRow = await typeAndFindPromptRow(setup, "hello")
  await openContextMenuAt(setup, 5, promptRow)
  expect(submitted).toBe(false)
  expect(setup.renderer.currentFocusedEditor?.plainText).toBe("hello")
})

test("menu appears at the clicked mouse coordinates and not at (0, 0)", async () => {
  await using setup = await promptApp()
  const promptRow = await typeAndFindPromptRow(setup, "hello world")
  const clickX = 12
  const menu = await openContextMenuAt(setup, clickX, promptRow)

  expect(menu.x).toBe(clickX)
  expect(menu.y).toBe(promptRow)
  expect(menu.x).not.toBe(0)
  expect(menu.y).not.toBe(0)

  const lines = setup.captureCharFrame().split("\n")
  expect(lines[0]).not.toContain("Copy")
  expect(lines[0]).not.toContain("Paste")
  expect(lines[promptRow + 1]!.indexOf("Copy")).toBeGreaterThanOrEqual(clickX)
  expect(lines[promptRow + 2]!.indexOf("Paste")).toBeGreaterThanOrEqual(clickX)
})

test("menu contains exactly Copy and Paste", async () => {
  await using setup = await promptApp()
  const promptRow = await typeAndFindPromptRow(setup, "hello")
  const menu = await openContextMenuAt(setup, 5, promptRow)

  expect(menu.getChildren()).toHaveLength(2)
  expect(menu.height).toBe(4)

  const frame = setup.captureCharFrame()
  expect(frame).toContain("Copy")
  expect(frame).toContain("Paste")
  expect(frame).not.toContain("Cut")
  expect(frame).not.toContain("Select All")
  expect(frame).not.toContain("Clear Input")
})

test("Copy is disabled when nothing is selected", async () => {
  const writes: string[] = []
  await using setup = await promptApp({
    clipboard: {
      async read() {
        return undefined
      },
      async write(text) {
        writes.push(text)
      },
    },
  })
  const promptRow = await typeAndFindPromptRow(setup, "hello")
  expect(setup.renderer.currentFocusedEditor?.getSelection()).toBeNull()

  const menu = await openContextMenuAt(setup, 5, promptRow)
  const copyLine = setup.captureCharFrame().split("\n")[menu.y + 1]!
  expect(copyLine).toContain("Copy")
  expect(copyLine).not.toContain("⌘C")

  // Clicking disabled Copy does not write, show toast, or close the menu.
  await setup.mockMouse.click(menu.x + 2, menu.y + 1, MouseButton.LEFT)
  await setup.renderOnce()
  expect(writes).toEqual([])
  expect(setup.captureCharFrame()).toContain("Paste")
  expect(setup.captureCharFrame()).not.toContain("Copied!")
  expect(setup.renderer.currentFocusedEditor?.plainText).toBe("hello")
})

test("Copy writes only selected text to clipboard and shows success toast only after write resolves", async () => {
  const writes: string[] = []
  const pendingWrite = Promise.withResolvers<void>()
  await using setup = await promptApp({
    clipboard: {
      async read() {
        return undefined
      },
      async write(text) {
        writes.push(text)
        return pendingWrite.promise
      },
    },
  })
  const promptRow = await typeAndFindPromptRow(setup, "hello world!")
  const editor = setup.renderer.currentFocusedEditor!
  editor.setSelection(6, 11)
  expect(editor.getSelectedText()).toBe("world")

  const menu = await openContextMenuAt(setup, 8, promptRow)
  expect(setup.captureCharFrame().split("\n")[menu.y + 1]).toContain("⌘C")

  await setup.mockMouse.click(menu.x + 2, menu.y + 1, MouseButton.LEFT)
  await setup.waitFor(() => !setup.captureCharFrame().includes("Paste"))
  expect(writes).toEqual(["world"])
  expect(setup.captureCharFrame()).not.toContain("Copied!")

  pendingWrite.resolve()
  await setup.waitForFrame((f) => f.includes("Copied!"))
})

test("Paste inserts text at cursor while preserving surrounding content", async () => {
  await using setup = await promptApp({
    clipboard: {
      async read() {
        return { data: "world", mime: "text/plain" }
      },
      async write() {},
    },
  })
  const promptRow = await typeAndFindPromptRow(setup, "hello !")
  const editor = setup.renderer.currentFocusedEditor!
  editor.cursorOffset = 6

  const menu = await openContextMenuAt(setup, 6, promptRow)
  await setup.mockMouse.click(menu.x + 2, menu.y + 2, MouseButton.LEFT)

  await setup.waitFor(() => editor.plainText === "hello world!")
  await setup.waitFor(() => !setup.captureCharFrame().includes("Copy"))
  expect(setup.captureCharFrame()).not.toContain("Copy")
})

test("Paste replaces selected text while preserving surrounding content", async () => {
  await using setup = await promptApp({
    clipboard: {
      async read() {
        return { data: "baz", mime: "text/plain" }
      },
      async write() {},
    },
  })
  const promptRow = await typeAndFindPromptRow(setup, "hello foo bar")
  const editor = setup.renderer.currentFocusedEditor!
  editor.setSelection(6, 9)
  expect(editor.getSelectedText()).toBe("foo")

  const menu = await openContextMenuAt(setup, 8, promptRow)
  await setup.mockMouse.click(menu.x + 2, menu.y + 2, MouseButton.LEFT)

  await setup.waitFor(() => editor.plainText === "hello baz bar")
  await setup.waitFor(() => !setup.captureCharFrame().includes("Copy"))
  expect(setup.captureCharFrame()).not.toContain("Copy")
})

test("Multiline paste works at cursor and when replacing selected text", async () => {
  let clipText = "alpha\nbeta"
  let submittedText = ""
  const submitted = Promise.withResolvers<string>()
  await using setup = await promptApp({
    clipboard: {
      async read() {
        return { data: clipText, mime: "text/plain" }
      },
      async write() {},
    },
    onPrompt: (body) => {
      submittedText = (body as { text: string }).text
      submitted.resolve(submittedText)
    },
  })

  // 2-line inline paste at cursor
  const promptRow = await typeAndFindPromptRow(setup, "start  end")
  const editor = setup.renderer.currentFocusedEditor!
  editor.cursorOffset = 6
  let menu = await openContextMenuAt(setup, 6, promptRow)
  await setup.mockMouse.click(menu.x + 2, menu.y + 2, MouseButton.LEFT)
  await setup.waitFor(() => editor.plainText === "start alpha\nbeta end")

  // 4-line paste replacing selected text expands cleanly on submit
  clipText = "line1\nline2\nline3\nline4"
  editor.setSelection(6, 16)
  expect(editor.getSelectedText()).toBe("alpha\nbeta")
  const updatedRow = setup.captureCharFrame().split("\n").findIndex((l) => l.includes("start alpha"))
  menu = await openContextMenuAt(setup, 6, updatedRow)
  await setup.mockMouse.click(menu.x + 2, menu.y + 2, MouseButton.LEFT)
  await setup.waitFor(() => editor.plainText.includes("[Pasted ~4 lines]"))

  setup.mockInput.pressEnter()
  expect(await submitted.promise).toBe("start line1\nline2\nline3\nline4  end")
})

test("mouse drag selection works with right-click Copy and edge clamping keeps menu on-screen", async () => {
  const writes: string[] = []
  await using setup = await promptApp({
    clipboard: {
      async read() {
        return undefined
      },
      async write(text) {
        writes.push(text)
      },
    },
  })
  const promptRow = await typeAndFindPromptRow(setup, "hello world!")
  const line = setup.captureCharFrame().split("\n")[promptRow]!
  const startCol = line.indexOf("world")
  const endCol = startCol + "world".length - 1

  await setup.mockMouse.drag(startCol, promptRow, endCol, promptRow)
  expect(setup.renderer.currentFocusedEditor?.getSelectedText()).toBe("world")

  // Right-click near the right edge of the prompt to verify clamping as well.
  const menu = await openContextMenuAt(setup, 96, promptRow)
  expect(menu.x).toBeLessThanOrEqual(setup.renderer.width - menu.width)
  expect(menu.x).toBeGreaterThan(0)
  expect(menu.y).toBe(promptRow)

  await setup.mockMouse.click(menu.x + 2, menu.y + 1, MouseButton.LEFT)
  await setup.waitForFrame((f) => f.includes("Copied!"))
  expect(writes).toContain("world")
})

test("Unicode and Bangla paste and copy work", async () => {
  const banglaUnicode = "হ্যালো বাংলা 🚀 — café"
  const writes: string[] = []
  await using setup = await promptApp({
    clipboard: {
      async read() {
        return { data: banglaUnicode, mime: "text/plain" }
      },
      async write(text) {
        writes.push(text)
      },
    },
  })
  const promptRow = await typeAndFindPromptRow(setup, "hi ")
  const editor = setup.renderer.currentFocusedEditor!

  let menu = await openContextMenuAt(setup, 5, promptRow)
  await setup.mockMouse.click(menu.x + 2, menu.y + 2, MouseButton.LEFT)
  await setup.waitFor(() => editor.plainText === `hi ${banglaUnicode}`)

  // Select the pasted Bangla/Unicode portion and copy it back
  editor.setSelection(3, editor.plainText.length)
  menu = await openContextMenuAt(setup, 5, promptRow)
  await setup.mockMouse.click(menu.x + 2, menu.y + 1, MouseButton.LEFT)
  await setup.waitForFrame((f) => f.includes("Copied!"))
  expect(writes).toEqual([banglaUnicode])
})

test("Clipboard errors and empty clipboard are handled safely", async () => {
  let mode: "write-error" | "read-error" | "empty-undefined" | "empty-string" = "write-error"
  await using setup = await promptApp({
    clipboard: {
      async read() {
        if (mode === "read-error") throw new Error("Clipboard read failed")
        if (mode === "empty-undefined") return undefined
        return { data: "", mime: "text/plain" }
      },
      async write() {
        if (mode === "write-error") throw new Error("Clipboard write failed")
      },
    },
  })
  const promptRow = await typeAndFindPromptRow(setup, "hello")
  const editor = setup.renderer.currentFocusedEditor!

  // 1) Copy error: no "Copied!" success toast, shows error toast
  editor.setSelection(0, 5)
  let menu = await openContextMenuAt(setup, 5, promptRow)
  await setup.mockMouse.click(menu.x + 2, menu.y + 1, MouseButton.LEFT)
  await setup.waitForFrame((f) => f.includes("Failed to copy"))
  expect(setup.captureCharFrame()).not.toContain("Copied!")
  expect(editor.plainText).toBe("hello")

  // 2) Paste read error: shows error toast, preserves prompt text
  mode = "read-error"
  menu = await openContextMenuAt(setup, 5, promptRow)
  await setup.mockMouse.click(menu.x + 2, menu.y + 2, MouseButton.LEFT)
  await setup.waitForFrame((f) => f.includes("Failed to paste"))
  expect(editor.plainText).toBe("hello")

  // 3) Empty clipboard (undefined and empty string): safe no-op, preserves selected text
  mode = "empty-undefined"
  editor.setSelection(1, 4)
  menu = await openContextMenuAt(setup, 5, promptRow)
  await setup.mockMouse.click(menu.x + 2, menu.y + 2, MouseButton.LEFT)
  await setup.waitFor(() => !setup.captureCharFrame().includes("Paste"))
  expect(editor.plainText).toBe("hello")

  mode = "empty-string"
  editor.setSelection(1, 4)
  menu = await openContextMenuAt(setup, 5, promptRow)
  await setup.mockMouse.click(menu.x + 2, menu.y + 2, MouseButton.LEFT)
  await setup.waitFor(() => !setup.captureCharFrame().includes("Paste"))
  expect(editor.plainText).toBe("hello")
})

test("Escape closes the menu", async () => {
  await using setup = await promptApp()
  const promptRow = await typeAndFindPromptRow(setup, "hello")
  await openContextMenuAt(setup, 5, promptRow)

  setup.mockInput.pressEscape()
  await setup.waitFor(() => !setup.captureCharFrame().includes("Copy"))
  expect(setup.captureCharFrame()).not.toContain("Copy")
  expect(setup.captureCharFrame()).not.toContain("Paste")
  expect(setup.renderer.currentFocusedEditor?.plainText).toBe("hello")
})

test("Clicking outside closes the menu", async () => {
  await using setup = await promptApp()
  const promptRow = await typeAndFindPromptRow(setup, "hello")
  await openContextMenuAt(setup, 5, promptRow)

  await setup.mockMouse.click(0, 0, MouseButton.LEFT)
  await setup.waitFor(() => !setup.captureCharFrame().includes("Copy"))
  expect(setup.captureCharFrame()).not.toContain("Copy")
  expect(setup.captureCharFrame()).not.toContain("Paste")
  expect(setup.renderer.currentFocusedEditor?.plainText).toBe("hello")
})

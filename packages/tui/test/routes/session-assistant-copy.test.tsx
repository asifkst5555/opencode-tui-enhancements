import { expect, test } from "bun:test"
import type { SessionMessageAssistant } from "@opencode/client"
import { testRender } from "@opentui/solid"
import { ConfigProvider } from "../../src/config"
import { createTuiResolvedConfig } from "../fixture/tui-runtime"
import { ThemeProvider } from "../../src/context/theme"
import { Toast, ToastProvider } from "../../src/ui/toast"
import { AssistantCopyButton } from "../../src/routes/session/assistant-copy-button"
import { TestTuiContexts } from "../fixture/tui-environment"
import { emptyThemeSource, tmpdir } from "../fixture/fixture"

test("copy button handles a plain mouse click and verifies clipboard contents before success", async () => {
  await using temporary = await tmpdir()
  const content = "Copied assistant response\nwith exact spacing.  "
  const write = Promise.withResolvers<void>()
  const read = Promise.withResolvers<{ data: string; mime: string }>()
  const writes: string[] = []
  const reads: string[] = []
  const app = await testRender(
    () => (
      <TestTuiContexts directory={temporary.path} paths={{ state: temporary.path }} clipboard={{
        async write(value) {
          writes.push(value)
          return write.promise
        },
        async read() {
          reads.push("read")
          return read.promise
        },
      }}>
        <ConfigProvider config={createTuiResolvedConfig()}>
          <ThemeProvider mode="dark" source={emptyThemeSource}>
            <ToastProvider>
              <box flexDirection="column">
                <text>Selection stays normal</text>
                <AssistantCopyButton
                  message={{
                    id: "msg_copy",
                    type: "assistant",
                    agent: "build",
                    model: { providerID: "test", id: "model" },
                    time: { created: 1, completed: 2 },
                    content: [{ type: "text", text: content }],
                  } satisfies SessionMessageAssistant}
                />
              </box>
              <Toast />
            </ToastProvider>
          </ThemeProvider>
        </ConfigProvider>
      </TestTuiContexts>
    ),
    { width: 48, height: 8, kittyKeyboard: true },
  )

  try {
    await app.renderOnce()
    const lines = app.captureCharFrame().split("\n")
    const row = lines.findIndex((line) => line.includes("▢ Copy"))
    const column = lines[row]!.indexOf("▢ Copy") + 2
    expect(row).toBeGreaterThanOrEqual(0)

    const selectionRow = lines.findIndex((line) => line.includes("Selection stays normal"))
    await app.mockMouse.drag(0, selectionRow, 8, selectionRow)
    expect(app.renderer.getSelection()?.getSelectedText()).toContain("Selection")
    expect(writes).toEqual([])
    app.renderer.clearSelection()

    await app.mockMouse.click(column, row)
    await app.waitForFrame((frame) => frame.includes("Copying…"))
    expect(writes).toEqual([content])
    expect(reads).toEqual([])
    expect(app.captureCharFrame()).not.toContain("Copied!")

    write.resolve()
    await app.waitFor(() => reads.length === 1)
    expect(app.captureCharFrame()).not.toContain("Copied!")

    read.resolve({ data: content, mime: "text/plain" })
    await app.waitForFrame((frame) => frame.includes("Copied!"))
    expect(writes).toEqual([content])
    expect(reads).toHaveLength(1)
  } finally {
    app.renderer.destroy()
  }
})

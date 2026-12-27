import { createMemo, createSignal, Show } from "solid-js"
import { TextAttributes, type MouseEvent } from "@opentui/core"
import { useRenderer } from "@opentui/solid"
import type { SessionMessageAssistant } from "@opencode/client"
import { useClipboard } from "../../context/clipboard"
import { useTheme } from "../../context/theme"
import { useToast } from "../../ui/toast"

export function assistantText(message: SessionMessageAssistant) {
  const text = message.content
    .flatMap((part) => (part.type === "text" ? [part.text] : []))
    .join("\n")
  return text.trim() ? text : undefined
}

export function AssistantCopyButton(props: { message: SessionMessageAssistant }) {
  const clipboard = useClipboard()
  const renderer = useRenderer()
  const theme = useTheme()
  const toast = useToast()
  const [hovered, setHovered] = createSignal(false)
  const [pending, setPending] = createSignal(false)
  const text = createMemo(() => assistantText(props.message))

  const copy = (event: MouseEvent) => {
    if (
      event.button !== 0 ||
      event.isDragging ||
      event.modifiers.ctrl ||
      event.modifiers.alt ||
      event.modifiers.shift ||
      renderer.getSelection()?.getSelectedText() ||
      pending()
    )
      return
    event.stopPropagation()
    const content = text()
    if (!content) return

    setPending(true)
    void clipboard
      .write(content)
      .then(async () => {
        const result = await clipboard.read()
        if (result?.mime !== "text/plain" || result.data !== content)
          throw new Error("Clipboard contents did not match the copied message")
        toast.show({ message: "Copied!", variant: "success" })
      })
      .catch(() => toast.show({ message: "Copy failed: clipboard verification failed", variant: "error" }))
      .finally(() => setPending(false))
  }

  return (
    <Show when={props.message.time.completed !== undefined && !props.message.retry && text()}>
      <text
        id={`assistant-copy-button:${props.message.id}`}
        selectable={false}
        wrapMode="none"
        flexShrink={0}
        marginLeft={1}
        fg={hovered() ? theme.text.action.secondary.hovered : theme.text.action.secondary.base}
        attributes={hovered() ? TextAttributes.BOLD : undefined}
        onMouseOver={() => setHovered(true)}
        onMouseOut={() => setHovered(false)}
        onMouseUp={copy}
      >
        {pending() ? "Copying…" : "▢ Copy"}
      </text>
    </Show>
  )
}

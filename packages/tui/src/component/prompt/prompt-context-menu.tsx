/** @jsxImportSource @opentui/solid */
import { BoxRenderable, MouseButton, TextareaRenderable } from "@opentui/core"
import { Portal } from "@opentui/solid"
import { createSignal, For, onCleanup, Show } from "solid-js"
import { useTerminalDimensions } from "../../util/terminal-dimensions"
import { useTheme } from "../../context/theme"
import { Keymap } from "../../context/keymap"

const CONTEXT_MENU_ZINDEX = 2700
const CONTEXT_MENU_MIN_WIDTH = 12

type MenuItem = {
  title: string
  disabled: boolean
  shortcut?: string
  onSelect: () => void
}

function MenuContent(props: {
  open: () => boolean
  x: () => number
  y: () => number
  input?: TextareaRenderable
  onClose: () => void
  onCopy: () => void
  onPaste: () => void
}) {
  const dimensions = useTerminalDimensions()
  const theme = useTheme()

  const items = (): MenuItem[] => {
    const selection = props.input?.getSelection()
    const hasSelection = selection !== null && selection !== undefined && selection.start !== selection.end
    return [
      { title: "Copy", disabled: !hasSelection, shortcut: "⌘C", onSelect: props.onCopy },
      { title: "Paste", disabled: false, shortcut: "⌘V", onSelect: props.onPaste },
    ]
  }

  const firstEnabled = items().findIndex((item) => !item.disabled)
  const [selectedIndex, setSelectedIndex] = createSignal(firstEnabled >= 0 ? firstEnabled : 0)

  const width = () =>
    Math.min(dimensions().width, Math.max(CONTEXT_MENU_MIN_WIDTH, ...items().map((item) => item.title.length + 10)))
  const height = () => Math.min(items().length + 2, dimensions().height)
  const left = () => Math.max(0, Math.min(props.x(), dimensions().width - width()))
  const top = () => {
    const y = props.y()
    return y + height() <= dimensions().height ? y : Math.max(0, y - height())
  }

  const selectIndex = (index: number) => {
    const count = items().length
    if (count === 0) return
    let next = ((index % count) + count) % count
    let attempts = 0
    while (items()[next].disabled && attempts < count) {
      next = (next + 1) % count
      attempts++
    }
    if (!items()[next].disabled) setSelectedIndex(next)
  }

  const moveUp = () => selectIndex(selectedIndex() - 1)
  const moveDown = () => selectIndex(selectedIndex() + 1)

  const activateSelected = () => {
    const item = items()[selectedIndex()]
    if (!item || item.disabled) return
    props.onClose()
    item.onSelect()
  }

  // This component only mounts while the menu is open, so the "menu" mode and
  // its keymap layer exist exactly while the menu is displayed.
  onCleanup(Keymap.use().mode.push("menu"))

  Keymap.createLayer(() => ({
    mode: "menu",
    enabled: () => props.open(),
    commands: [
      { bind: "up", title: "Previous menu item", group: "Prompt Context Menu", run: moveUp },
      { bind: "down", title: "Next menu item", group: "Prompt Context Menu", run: moveDown },
      { bind: "return", title: "Activate menu item", group: "Prompt Context Menu", run: activateSelected },
      { bind: "escape,ctrl+c", title: "Close menu", group: "Prompt Context Menu", run: props.onClose },
    ],
  }))

  return (
    <Portal
      ref={(container) => {
        if (!(container instanceof BoxRenderable)) return
        container.position = "absolute"
        container.left = 0
        container.top = 0
        container.zIndex = CONTEXT_MENU_ZINDEX
      }}
    >
      <box
        position="absolute"
        left={0}
        top={0}
        width={dimensions().width}
        height={dimensions().height}
        zIndex={CONTEXT_MENU_ZINDEX}
        onMouseDown={(event) => {
          props.onClose()
          event.preventDefault()
          event.stopPropagation()
        }}
      >
        <box
          id="prompt-context-menu"
          position="absolute"
          left={left()}
          top={top()}
          width={width()}
          height={height()}
          zIndex={1}
          backgroundColor={theme.background.raised.base}
          border={["left", "right", "top", "bottom"]}
          borderColor={theme.border.base}
          onMouseDown={(event) => {
            event.preventDefault()
            event.stopPropagation()
          }}
        >
          <For each={items()}>
            {(item, index) => (
              <box
                width="100%"
                height={1}
                paddingLeft={1}
                paddingRight={1}
                flexShrink={0}
                backgroundColor={
                  item.disabled
                    ? undefined
                    : selectedIndex() === index()
                      ? theme.background.raised.high
                      : theme.background.raised.base
                }
                onMouseOver={() => {
                  if (item.disabled) return
                  setSelectedIndex(index())
                }}
                onMouseDown={(event) => {
                  event.preventDefault()
                  event.stopPropagation()
                }}
                onMouseUp={(event) => {
                  event.preventDefault()
                  event.stopPropagation()
                  if (event.button !== MouseButton.LEFT) return
                  if (item.disabled) return
                  props.onClose()
                  item.onSelect()
                }}
              >
                <text fg={item.disabled ? theme.text.muted : theme.text.base} wrapMode="none" truncate selectable={false}>
                  {item.title}
                  {item.shortcut && !item.disabled ? "  " + item.shortcut : null}
                </text>
              </box>
            )}
          </For>
        </box>
      </box>
    </Portal>
  )
}

export function PromptContextMenu(props: {
  open: () => boolean
  x: () => number
  y: () => number
  input?: TextareaRenderable
  onClose: () => void
  onCopy: () => void
  onPaste: () => void
}) {
  return (
    <Show when={props.open()} fallback={null}>
      <MenuContent {...props} />
    </Show>
  )
}

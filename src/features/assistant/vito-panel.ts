import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'

// Vito beside any screen on a computer: the floating button and "Preguntale a Vito" open it
// there instead of taking the person away. It keeps its conversation while they move around
// (and through a reload, for the tab). On a phone the page is the way to Vito.

export interface VitoPanel {
  /** Vito is for this person (supervisor or admin). */
  available: boolean
  open: boolean
  conversation: string | null
  /** A question brought from a screen, to send or change; `seq` tells a new one apart. */
  question: { text: string; seq: number } | null
  show: (question?: string) => void
  hide: () => void
  setConversation: (id: string | null) => void
}

export const VitoPanelContext = createContext<VitoPanel | null>(null)
export const useVitoPanel = () => useContext(VitoPanelContext)

/** Whether the screen is wide enough for the panel (a computer). */
export const panelFits = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(min-width: 1024px)').matches)

const KEY = 'vito-panel'
const load = (): { open: boolean; conversation: string | null } => {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as { open?: unknown; conversation?: unknown } | null
    return { open: v?.open === true, conversation: typeof v?.conversation === 'string' ? v.conversation : null }
  } catch {
    return { open: false, conversation: null }
  }
}

/** The panel's state, for the app shell to provide. */
export function useVitoPanelState(available: boolean): VitoPanel {
  const [state, setState] = useState(load)
  const [question, setQuestion] = useState<VitoPanel['question']>(null)
  useEffect(() => {
    try {
      sessionStorage.setItem(KEY, JSON.stringify(state))
    } catch {
      // Private mode or full: the panel just does not survive a reload.
    }
  }, [state])
  const show = useCallback((text?: string) => {
    setState((s) => ({ ...s, open: true }))
    if (text) setQuestion((q) => ({ text, seq: (q?.seq ?? 0) + 1 }))
  }, [])
  const hide = useCallback(() => setState((s) => ({ ...s, open: false })), [])
  const setConversation = useCallback((conversation: string | null) => setState((s) => ({ ...s, conversation })), [])
  return useMemo(() => ({ available, open: available && state.open, conversation: state.conversation, question, show, hide, setConversation }),
    [available, state, question, show, hide, setConversation])
}

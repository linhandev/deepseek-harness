/** Rename dialog shared by Session menus, shortcuts, and title double-clicks. */
import { useCallback, useEffect, useRef, useState } from 'react'
import { Button, Modal, observeComposition } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type {
  SessionRenameDialogInjected, SessionRenameDialogProps, SessionRenameTarget,
} from '../contract/slots.ts'
import css from '../rows/WorkspaceBrowser.module.css'

/**
 * The `shell.overlay` entry: nothing while no rename is requested, otherwise
 * one dialog per request (keyed by the Session, so a new request starts a
 * fresh draft). Sessions have no client-side name-conflict rule (the host
 * normalizes), and unlike Workspace rename an unchanged title is NOT
 * blocked. An unnamed Session starts with an empty draft and requires a name.
 * @param props - the request hook, its settlement, the rename hop, and the locale seat.
 * @returns the open dialog, or null.
 */
export function SessionRenameDialog({ useRenameRequest, settleSessionRename, renameSession, t }: SessionRenameDialogProps) {
  const request = useRenameRequest(pending => pending)
  if (request === null) return null
  return (
    <RenameForm
      key={request.sessionId}
      request={request}
      renameSession={renameSession}
      onSettle={settleSessionRename}
      t={t}
    />
  )
}

/** One request's dialog: the draft seeds from the request on mount; in-flight and error state die with it. */
function RenameForm({ request, renameSession, onSettle, t }: {
  request: SessionRenameTarget
  renameSession: SessionRenameDialogInjected['renameSession']
  onSettle: () => void
  t: SessionRenameDialogProps['t']
}) {
  const [draft, setDraft] = useState(request.currentTitle)
  const [renaming, setRenaming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // IME composition: Enter that commits a composition must not submit. The
  // shared guard also covers the closing keydown some engines deliver after
  // compositionend (Modal and Menu use the same observer). The dialog is
  // portaled into this page's document, which is the document observed here.
  const composition = useRef<ReturnType<typeof observeComposition> | null>(null)
  useEffect(() => {
    const observer = observeComposition(document)
    composition.current = observer
    return () => {
      composition.current = null
      observer.dispose()
    }
  }, [])
  const trimmed = draft.trim()
  const blocked = renaming || trimmed === ''
  const close = useCallback((): void => {
    if (renaming) return
    onSettle()
  }, [onSettle, renaming])
  const confirm = useCallback((): void => {
    if (blocked) return
    setRenaming(true)
    setError(null)
    renameSession(request.sessionId, trimmed).then(() => {
      setRenaming(false)
      onSettle()
    }).catch((reason: unknown) => {
      setRenaming(false)
      setError(reason instanceof Error ? reason.message : String(reason))
    })
  }, [blocked, onSettle, renameSession, request.sessionId, trimmed])
  return (
    <Modal
      open
      onClose={close}
      closeLabel={t('close')}
      title={t('rename.session.title')}
      footer={(
        <>
          <Button variant="outline" disabled={renaming} onClick={close}>{t('cancel')}</Button>
          <Button variant="primary" disabled={blocked} onClick={confirm}>{t('rename')}</Button>
        </>
      )}
    >
      <input
        className={css.renameInput}
        value={draft}
        aria-label={t('field.sessionName')}
        data-modal-autofocus
        disabled={renaming}
        onFocus={(e) => { e.target.select() }}
        onChange={(e) => { setDraft(e.target.value); setError(null) }}
        onKeyDown={(e) => {
          // The helper reads the DOM KeyboardEvent (nativeEvent.isComposing):
          // a React SyntheticEvent does not expose isComposing itself.
          if (composition.current?.guards(e.nativeEvent) === true) return
          if (e.key === 'Enter') {
            e.preventDefault()
            confirm()
          }
        }}
      />
      {error !== null && <div className={css.renameError} role="alert">{error}</div>}
    </Modal>
  )
}

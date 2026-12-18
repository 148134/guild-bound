import { useEffect, useRef } from 'react'
import { motion } from 'framer-motion'
import type { DialogueNode } from '../game/types'

interface Props {
  node: DialogueNode
  nodeKey: string
  onChoose: (next: string | null) => void
  onClose: () => void
}

export function DialogBox({ node, nodeKey, onChoose, onClose }: Props) {
  const firstChoice = useRef<HTMLButtonElement>(null)

  // Move focus to the first choice whenever the node changes so keyboard users can continue.
  useEffect(() => {
    firstChoice.current?.focus()
  }, [nodeKey])

  return (
    <div className="dialog-wrap">
      <motion.div
        className="dialog"
        role="dialog"
        aria-label={`Conversation with ${node.speaker}`}
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 40 }}
        transition={{ duration: 0.2 }}
      >
        <div className="dialog-head">
          <span className="npc-avatar" aria-hidden="true" />
          <strong>{node.speaker}</strong>
          <button type="button" className="dialog-close" onClick={onClose} aria-label="Close conversation">
            ×
          </button>
        </div>
        <p className="dialog-text">{node.text}</p>
        <div className="choices">
          {node.choices.map((choice, i) => (
            <button
              key={choice.label}
              ref={i === 0 ? firstChoice : undefined}
              type="button"
              className="choice"
              onClick={() => onChoose(choice.next)}
            >
              {choice.label}
            </button>
          ))}
        </div>
      </motion.div>
    </div>
  )
}

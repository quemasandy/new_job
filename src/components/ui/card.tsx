import type { HTMLAttributes, ReactNode } from 'react'

export type CardProps = HTMLAttributes<HTMLElement> & {
  as?: 'div' | 'section' | 'article' | 'li'
  children?: ReactNode
}

/** Bordered surface. Pass `as="section"` plus aria-labelledby for page sections. */
export function Card({ as: Tag = 'div', className = '', ...props }: CardProps) {
  return <Tag className={`rounded-lg border border-line bg-surface ${className}`} {...props} />
}

'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'

const GROUPS = [
  [
    { href: '/', label: 'Hoy' },
    { href: '/pipeline', label: 'Pipeline' },
    { href: '/dashboard', label: 'Dashboard' },
  ],
  [
    { href: '/empresas', label: 'Empresas' },
    { href: '/contactos', label: 'Contactos' },
    { href: '/estrategias', label: 'Estrategias' },
  ],
  [
    { href: '/perfil', label: 'Perfil' },
    { href: '/ajustes', label: 'Ajustes' },
  ],
] as const

export function Nav({ capture }: { capture: ReactNode }) {
  const pathname = usePathname()
  const isActive = (href: string) => (href === '/' ? pathname === '/' : pathname.startsWith(href))

  return (
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-2.5 sm:px-6">
        <Link href="/" className="font-display text-lg font-semibold tracking-tight text-ink">
          Job Acquisition
        </Link>
        <nav aria-label="Principal" className="order-last flex w-full flex-wrap items-center gap-y-1 lg:order-none lg:w-auto lg:flex-1">
          {GROUPS.map((group, i) => (
            <ul
              key={i}
              className={`flex items-center gap-0.5 ${i > 0 ? 'ml-2 border-l border-line pl-2' : ''}`}
            >
              {group.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={isActive(item.href) ? 'page' : undefined}
                    className={`block rounded-md px-2.5 py-1.5 text-sm ${
                      isActive(item.href)
                        ? 'bg-accent-tint font-semibold text-accent-strong'
                        : 'text-ink-soft hover:bg-sunken hover:text-ink'
                    }`}
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          ))}
        </nav>
        <div className="ml-auto lg:ml-0">{capture}</div>
      </div>
    </header>
  )
}

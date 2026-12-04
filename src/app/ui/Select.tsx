import type { SelectHTMLAttributes } from 'react'
import { cn } from './cn'

export function Select({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn('select h-10 shadow-sm', className)}
      {...props}
    />
  )
}


import type { ComponentProps } from 'react'
import { Link } from 'react-router'
import styles from './Button.module.css'

type Variant = 'primary' | 'secondary'

const classNames = (variant: Variant, className: string) =>
  `${styles.button} ${styles[variant]} ${className}`

export function Button({
  className = '',
  type = 'button',
  variant = 'primary',
  ...props
}: ComponentProps<'button'> & { variant?: Variant }) {
  return <button type={type} className={classNames(variant, className)} {...props} />
}

/** 버튼처럼 보이는 링크. */
export function ButtonLink({
  className = '',
  variant = 'primary',
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link className={classNames(variant, className)} {...props} />
}

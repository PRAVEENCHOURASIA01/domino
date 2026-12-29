import type { ButtonHTMLAttributes } from 'react';
import css from './Button.module.css';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  look?: 'plain' | 'primary' | 'quiet' | 'on';
}

export const Button = ({ look = 'plain', className = '', type = 'button', ...rest }: Props) => (
  <button type={type} className={`${css.button} ${look === 'plain' ? '' : css[look]} ${className}`} {...rest} />
);

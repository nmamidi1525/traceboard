import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * The shadcn class helper.
 *
 * `clsx` resolves conditionals and arrays; `tailwind-merge` then discards
 * earlier classes that a later one overrides, so a caller can pass
 * `className="p-8"` to a component whose base is `p-4` and actually get `p-8`
 * instead of two competing declarations.
 *
 * Every component in src/components/ui composes its classes through this.
 */
export function cn(...inputs: ClassValue[]): string {
    return twMerge(clsx(inputs));
}

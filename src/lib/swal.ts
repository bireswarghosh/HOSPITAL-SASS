'use client'

import Swal, { type SweetAlertIcon } from 'sweetalert2'

/**
 * System-wide popup helper - every user-facing popup in the app goes through
 * SweetAlert2 via these functions. No native browser popups should remain
 * anywhere under `src`.
 */

const base = {
  // Colors follow the runtime theme via CSS variables (see globals.css
  // `.swal-system-*` rules). SweetAlert2 accepts any CSS color string.
  confirmButtonColor: 'var(--dc-accent)',
  cancelButtonColor: 'var(--dc-dim)',
  customClass: {
    popup: 'swal-system-popup',
    title: 'swal-system-title',
    htmlContainer: 'swal-system-html',
    icon: 'swal-system-icon',
    confirmButton: 'swal-system-confirm',
    cancelButton: 'swal-system-cancel',
    actions: 'swal-system-actions',
  },
}

/** Fire-and-forget info/warning popup. Await it only if you need to wait. */
export function swalAlert(text: string, icon: SweetAlertIcon = 'warning') {
  return Swal.fire({ ...base, icon, text, confirmButtonText: 'OK' })
}

/** Error popup. */
export function swalError(text: string) {
  return Swal.fire({ ...base, icon: 'error', title: 'Error', text, confirmButtonText: 'OK' })
}

/** Info popup that auto-dismisses - no OK button needed. */
export function swalInfo(text: string) {
  return Swal.fire({
    ...base,
    icon: 'info',
    title: 'Note',
    text,
    timer: 2600,
    timerProgressBar: true,
    showConfirmButton: false,
  })
}

/** Success popup (auto-closes). */
export function swalSuccess(text: string) {
  return Swal.fire({ ...base, icon: 'success', title: 'Done', text, timer: 2200, showConfirmButton: false })
}

/**
 * Confirmation popup. Resolves `true` when the user presses the confirm
 * button, `false` on cancel/dismiss. Always `await` it:
 * `if (!(await swalConfirm('Delete?'))) return`
 */
export async function swalConfirm(
  text: string,
  opts?: { title?: string; confirmText?: string; danger?: boolean }
): Promise<boolean> {
  const res = await Swal.fire({
    ...base,
    icon: 'question',
    title: opts?.title ?? 'Are you sure?',
    text,
    showCancelButton: true,
    confirmButtonText: opts?.confirmText ?? 'Yes',
    cancelButtonText: 'No',
    // Dangerous confirms use the theme red; safe ones keep the theme accent.
    confirmButtonColor: opts?.danger === false ? 'var(--dc-accent)' : 'var(--dc-accent-alt)',
    reverseButtons: true,
    focusCancel: true,
  })
  return res.isConfirmed
}

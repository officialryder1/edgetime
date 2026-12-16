'use client'

import { Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'

/** Opens the browser's print window; "Save as PDF" there makes the PDF. Hidden on paper. */
export function PrintButton() {
  return (
    <div className="print:hidden">
      <Button type="button" onClick={() => window.print()}>
        <Printer aria-hidden="true" />
        Download PDF
      </Button>
      <p className="mt-1.5 text-sm text-muted-foreground">Opens your browser&rsquo;s print window: choose Save as PDF.</p>
    </div>
  )
}

"use client";

import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { InvoiceLineItem } from "@/data/clinic-contracts";
import { cn } from "@/lib/utils";

export interface InvoiceLineItemsLabels {
  procedure: string;
  tooth: string;
  fee: string;
  generalTooth: string;
  total: string;
  paid: string;
  balanceDue: string;
  currency: string;
}

export interface InvoiceLineItemsTableProps {
  items: readonly InvoiceLineItem[];
  totalFeeEgp: number;
  paidAmountEgp: number;
  balanceEgp: number;
  labels: InvoiceLineItemsLabels;
  formatAmount?: (amount: number) => string;
  className?: string;
}

const defaultFormatAmount = (amount: number) => amount.toLocaleString();

/**
 * Shared 3-column (Procedure | Tooth | Fee) itemized invoice table with totals footer.
 */
export function InvoiceLineItemsTable({
  items,
  totalFeeEgp,
  paidAmountEgp,
  balanceEgp,
  labels,
  formatAmount = defaultFormatAmount,
  className,
}: InvoiceLineItemsTableProps) {
  return (
    <Table className={className}>
      <TableHeader>
        <TableRow>
          <TableHead>{labels.procedure}</TableHead>
          <TableHead className="sm:w-32">{labels.tooth}</TableHead>
          <TableHead className="whitespace-nowrap text-end sm:w-36">
            {labels.fee}
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((item) => (
          <TableRow key={item.id}>
            <TableCell className="whitespace-normal font-medium text-foreground">
              {item.procedure}
            </TableCell>
            <TableCell className="text-muted-foreground">
              {item.tooth || labels.generalTooth}
            </TableCell>
            <TableCell className="whitespace-nowrap text-end font-semibold tabular-nums text-foreground">
              {formatAmount(item.feeEgp)} {labels.currency}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
      <TableFooter>
        <TableRow>
          <TableCell colSpan={2} className="font-semibold text-foreground">
            {labels.total}
          </TableCell>
          <TableCell className="whitespace-nowrap text-end font-bold tabular-nums text-foreground">
            {formatAmount(totalFeeEgp)} {labels.currency}
          </TableCell>
        </TableRow>
        <TableRow>
          <TableCell colSpan={2} className="text-muted-foreground">
            {labels.paid}
          </TableCell>
          <TableCell className="whitespace-nowrap text-end font-medium tabular-nums text-brand-primary">
            {formatAmount(paidAmountEgp)} {labels.currency}
          </TableCell>
        </TableRow>
        <TableRow>
          <TableCell colSpan={2} className="font-bold text-foreground">
            {labels.balanceDue}
          </TableCell>
          <TableCell
            className={cn(
              "whitespace-nowrap text-end text-base font-bold tabular-nums",
              balanceEgp > 0 ? "text-destructive" : "text-foreground"
            )}
          >
            {formatAmount(balanceEgp)} {labels.currency}
          </TableCell>
        </TableRow>
      </TableFooter>
    </Table>
  );
}

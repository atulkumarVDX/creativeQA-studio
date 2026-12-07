import { RotateCcw } from "lucide-react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

type ResetMarksButtonProps = {
  /** Marks saved for the open package, in every view. */
  count: number;
  onReset: () => void;
  /** Trigger style: the review panel's icon button (default) or a labelled button. */
  trigger?: "icon" | "label";
  triggerClassName?: string;
};

/** Clears the open package's review marks after a confirmation. */
export function ResetMarksButton({ count, onReset, trigger = "icon", triggerClassName }: ResetMarksButtonProps) {
  const label = `${count} review mark${count === 1 ? "" : "s"}`;
  return <AlertDialog>
    <AlertDialogTrigger asChild>
      {trigger === "label"
        ? <button type="button" className={triggerClassName} disabled={!count} title={count ? undefined : "No marks to reset"}>Reset marks</button>
        : <button type="button" className="review-icon-button" disabled={!count}
          title={count ? "Reset marks for this package" : "No marks to reset"}>
          <RotateCcw aria-hidden="true" /><span className="sr-only">Reset marks</span>
        </button>}
    </AlertDialogTrigger>
  <AlertDialogContent size="sm">
      <AlertDialogHeader>
        <AlertDialogTitle>Reset {label}?</AlertDialogTitle>
        <AlertDialogDescription>
          Every Intentional and To designer mark on this package is cleared, in all sizes. Findings stay as they are. This can’t be undone.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>Cancel</AlertDialogCancel>
        <AlertDialogAction variant="destructive" onClick={onReset}>Reset marks</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>;
}

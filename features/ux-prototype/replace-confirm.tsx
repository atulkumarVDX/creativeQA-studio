import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type ReplaceConfirmProps = { open: boolean; onOpenChange: (open: boolean) => void; onConfirm: () => void };

/** Asked before replacing a package that already has review marks. */
export function ReplaceConfirm({ open, onOpenChange, onConfirm }: ReplaceConfirmProps) {
  return <AlertDialog open={open} onOpenChange={onOpenChange}>
    <AlertDialogContent size="sm">
      <AlertDialogHeader>
        <AlertDialogTitle>Open a different ZIP?</AlertDialogTitle>
        <AlertDialogDescription>
          Your marks on this package stay saved in this browser. They come back when you open the same ZIP again.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>Keep reviewing</AlertDialogCancel>
        <AlertDialogAction onClick={onConfirm}>Choose ZIP</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>;
}

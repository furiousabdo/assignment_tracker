import { CalendarPlus } from "lucide-react";
import { Button, PageHeader } from "@/components/ui";
import { AcademicCalendar } from "@/features/AcademicCalendar";
import { useUI } from "@/store/ui";

export function CalendarPage() {
  return (
    <div>
      <PageHeader title="Calendar" actions={<Button variant="primary" icon={CalendarPlus} onClick={() => useUI.getState().openQuickAdd({ kind: "event" })}>New event</Button>} />
      <AcademicCalendar />
    </div>
  );
}

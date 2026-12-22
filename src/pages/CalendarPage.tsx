import { CalendarPlus } from "lucide-react";
import { Button, PageHeader } from "@/components/ui";
import { AcademicCalendar } from "@/features/AcademicCalendar";
import { usePhone } from "@/lib/phone";
import { useUI } from "@/store/ui";

export function CalendarPage() {
  const phone = usePhone();
  return (
    <div>
      {/* On a phone the month is the heading, and the tab bar already names the screen. */}
      {phone ? <h1 className="sr-only">Calendar</h1> : <PageHeader title="Calendar" actions={<Button variant="primary" icon={CalendarPlus} onClick={() => useUI.getState().openQuickAdd({ kind: "event" })}>New event</Button>} />}
      <AcademicCalendar />
    </div>
  );
}

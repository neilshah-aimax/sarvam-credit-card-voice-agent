import { StaffNav } from "@/components/StaffNav";
import { LiveMonitor } from "./LiveMonitor";

export const dynamic = "force-dynamic";

export default function MonitorCall({ params }: { params: { id: string } }) {
  return (
    <div className="staff">
      <StaffNav active="monitor" />
      <LiveMonitor id={params.id} />
    </div>
  );
}

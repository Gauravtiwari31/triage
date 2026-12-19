import type { ServiceStatus } from '../../api/status';
import { cn } from '../../lib/cn';
import { SERVICE_STATUS } from '../../lib/labels';

export function ServiceStatusMark({ status }: { status: ServiceStatus }) {
  const { label, dot } = SERVICE_STATUS[status];
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <span aria-hidden="true" className={cn('size-2.5 shrink-0 rounded-full', dot)} />
      {label}
    </span>
  );
}

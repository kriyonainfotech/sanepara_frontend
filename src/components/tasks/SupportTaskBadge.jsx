import { MessageCircle } from 'lucide-react';

export default function SupportTaskBadge({ task }) {
  if (!task.supportQuery) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-violet-100 px-1.5 py-0.5 text-[11px] font-semibold text-violet-800">
      <MessageCircle className="h-3 w-3" aria-hidden="true" />
      Support Query
    </span>
  );
}

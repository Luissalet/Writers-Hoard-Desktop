import type { ReactNode } from 'react';

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  message: string;
  action?: { label: string; onClick: () => void };
}

export default function EmptyState({ icon, title, message, action }: EmptyStateProps) {
  return (
    <div className="wh-nothing">
      <span aria-hidden="true">{icon}</span>
      <h3>{title}</h3>
      <p>{message}</p>
      {action && (
        <button type="button" onClick={action.onClick} className="h-btn">
          {action.label}
        </button>
      )}
    </div>
  );
}

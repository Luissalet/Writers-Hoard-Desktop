import { useEffect } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from '@/components/common/toast';
import { useTranslation } from '@/i18n/useTranslation';
import { applyFamilyTarget } from '@/services/familyOpen/open';
import { familyOpenTarget, type FamilyOpenDelivery, type FamilyOpenTarget } from '@/services/familyOpen/targets';
import { requestPublishingOpen } from '@/engines/publishing/openRequest';

/** Deliveries already shown, so the event and the take-on-mount never show one twice. */
let lastSeq = 0;

/**
 * Listens for "show this" from the family (the hub posts a URI to the bridge,
 * main brings the window forward and relays it here) and goes there at once,
 * whatever view is open. Renders nothing.
 */
export default function FamilyOpenReceiver() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  useEffect(() => {
    const bridge = window.electronAPI?.family;
    if (!bridge?.onOpen) return;
    const show = (delivery: FamilyOpenDelivery | null) => {
      if (!delivery || typeof delivery.seq !== 'number' || delivery.seq <= lastSeq) return;
      lastSeq = delivery.seq;
      // Only this app's own places: main refuses anything else, and so does this side.
      const target = familyOpenTarget(delivery.uri, delivery.locator ?? undefined);
      if (!target) return;
      void applyFamilyTarget(target, to => navigate(to)).then(outcome => {
        if (!outcome.ok) toast.error(t(`family.open.error.${outcome.code}`));
      });
    };
    const stop = bridge.onOpen(delivery => {
      show(delivery);
      // Taken so the same delivery is not handed over again after a reload.
      void bridge.takePendingOpen().catch(() => null);
    });
    // A delivery that arrived while this window was still loading.
    void bridge.takePendingOpen().then(show).catch(() => undefined);
    return stop;
  }, [navigate, t]);
  return null;
}

/**
 * The internal route `/open?uri=&locator=`: the one address inside the app that
 * stands for "wherever this family URI lives". It only accepts a URI; the
 * destination comes from this app's table. Anything else lands on the home page.
 */
export function FamilyOpenRoute() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const target = familyOpenTarget(params.get('uri'), params.get('locator') ?? undefined);
  const item = target?.kind === 'item' || target?.kind === 'project' ? JSON.stringify(target) : '';
  useEffect(() => {
    if (!item) return;
    let active = true;
    void applyFamilyTarget(JSON.parse(item) as FamilyOpenTarget, to => { if (active) navigate(to, { replace: true }); }).then(outcome => {
      if (!active || outcome.ok) return;
      toast.error(t(`family.open.error.${outcome.code}`));
      navigate('/', { replace: true });
    });
    return () => { active = false; };
  }, [item, navigate, t]);
  if (item) return null;
  if (!target) return <Navigate to="/" replace />;
  if (target.kind === 'library-document' || target.kind === 'library-collections') requestPublishingOpen({ module: target.module, hash: target.hash });
  return <Navigate to={target.route} replace />;
}

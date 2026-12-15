import type { S2Agreement } from '@unimarket/contracts/agreements';

export function OperationProgress({
  agreement: a,
  product = false,
}: {
  agreement?: S2Agreement;
  product?: boolean;
}) {
  const direct = a ? a.listingType === 'PRODUCT' : product;
  const completed = a?.status === 'COMPLETED';
  const stage =
    !a || a.status === 'PENDING_ACCEPTANCE' ? 0 : a.payment.status !== 'CONFIRMED' ? 1 : 2;
  return (
    <ol className="operation-progress" aria-label="Etapas de la operación">
      {[direct ? 'Acuerdo' : 'Propuesta / Acuerdo', 'Pago', 'Entrega'].map((label, i) => (
        <li
          key={label}
          className={completed || i < stage ? 'is-done' : i === stage ? 'is-current' : ''}
          aria-current={!completed && i === stage && a?.status !== 'CANCELLED' ? 'step' : undefined}
        >
          <span className="step-number" aria-hidden="true">
            {completed || i < stage ? '✓' : i + 1}
          </span>
          <span>
            {i + 1}. {label}
          </span>
        </li>
      ))}
    </ol>
  );
}

export function nextOperation(a: S2Agreement, userId?: string) {
  const buyer = userId === a.buyerId,
    actions = a.allowedActions;
  const choices = [
    [
      'REPORT_REFUND',
      'Registrar reembolso',
      'Registra la devolución externa para que el comprador la confirme.',
    ],
    ['CONFIRM_REFUND', 'Confirmar reembolso', 'Verifica que recibiste la devolución en tu cuenta.'],
    [
      'DECIDE_MUTUAL_CANCELLATION',
      'Responder anulación',
      'La otra persona solicitó anular la operación.',
    ],
    [
      'ACCEPT_VERSION',
      a.listingType === 'PRODUCT' ? 'Confirmar acuerdo' : 'Aceptar propuesta',
      'Revisa las condiciones vigentes antes de aceptar.',
    ],
    [
      'CLARIFY_PAYMENT',
      'Aclarar pago',
      'El vendedor observó el pago; conserva el historial y adjunta tu aclaración.',
    ],
    [
      'REPORT_PAYMENT',
      'Registrar pago',
      'Realiza el pago externo y adjunta tu comprobante privado.',
    ],
    [
      'CONFIRM_PAYMENT',
      'Revisar pago recibido',
      'Comprueba el ingreso en tu cuenta antes de confirmarlo.',
    ],
    [
      'CONFIRM_RECEIPT',
      'Confirmar entrega',
      'Confirma únicamente cuando hayas recibido el producto o servicio.',
    ],
    [
      'REPORT_FULFILLMENT',
      'Informar entrega',
      'El pago fue confirmado; registra la entrega o realización.',
    ],
    [
      'COMPLETE',
      'Completar operación',
      'Pago y recepción confirmados; puedes cerrar la operación.',
    ],
  ];
  for (const [action, label, message] of choices)
    if (
      actions.includes(action as S2Agreement['allowedActions'][number]) &&
      !(action === 'REPORT_FULFILLMENT' && a.payment.status !== 'CONFIRMED')
    )
      return { label, message };
  if (a.status === 'COMPLETED')
    return { label: 'Ver operación completada', message: 'Compra, pago y entrega completados.' };
  if (a.status === 'CANCELLED')
    return {
      label: 'Ver cancelación',
      message:
        a.refund.status === 'REFUNDED'
          ? 'Devolución recibida y ciclo financiero cerrado.'
          : a.refund.status === 'REPORTED'
            ? 'Esperando confirmación del comprador sobre el reembolso.'
            : 'La operación está cancelada.',
    };
  if (a.status === 'PENDING_ACCEPTANCE')
    return {
      label: 'Ver propuesta',
      message: 'Esperando que la otra persona acepte las condiciones vigentes.',
    };
  if (a.payment.status === 'REPORTED')
    return { label: 'Ver seguimiento', message: 'Esperando que el vendedor verifique el pago.' };
  if (a.payment.status === 'UNREPORTED' || a.payment.status === 'OBSERVED')
    return {
      label: 'Ver seguimiento',
      message: buyer
        ? 'Revisa las instrucciones de pago.'
        : 'Esperando que el comprador registre o aclare el pago.',
    };
  return {
    label: 'Ver seguimiento',
    message: buyer
      ? 'Esperando que el vendedor informe la entrega o realización.'
      : 'Esperando que el comprador confirme la recepción.',
  };
}

/**
 * Sub portal strings — English + Spanish (sub-portal train). Field subs are
 * often Spanish-first; every user-visible string on the portal lives here so
 * the Español toggle covers the whole page. Plain Mexican-Spanish
 * construction vocabulary, reviewed copy — no machine placeholders.
 */

export type SubPortalLang = 'en' | 'es'

const STRINGS = {
  statementKind: { en: 'Subcontractor statement', es: 'Estado de cuenta del subcontratista' },
  preparedOn: { en: 'Prepared', es: 'Preparado el' },
  workAndPay: { en: 'Work & pay statement', es: 'Resumen de trabajo y pagos' },
  currentAsOfToday: { en: 'Everything current as of today', es: 'Todo al día de hoy' },
  owedToYou: { en: 'Owed to you', es: 'Se le debe' },
  queuedForRun: { en: 'queued for the {day} pay run', es: 'en la corrida de pago del {day}' },
  printStatement: { en: 'Print statement', es: 'Imprimir estado' },
  printHint: { en: 'Saves as a PDF from the print dialog', es: 'Se guarda como PDF desde la ventana de impresión' },
  howPayWorks: { en: 'How pay works here', es: 'Así funcionan los pagos' },
  yourJobs: { en: 'Your jobs right now', es: 'Sus trabajos actuales' },
  yourJobsNote: { en: "agreed price · what's been paid · what's open", es: 'precio acordado · pagado · pendiente' },
  noOpenJobs: { en: 'No open balances right now — everything is settled up.', es: 'No hay saldos pendientes — todo está al corriente.' },
  inProgress: { en: 'In progress', es: 'En curso' },
  workComplete: { en: 'Work complete', es: 'Trabajo terminado' },
  agreed: { en: 'Agreed', es: 'Acordado' },
  paidLabel: { en: 'Paid', es: 'Pagado' },
  openLabel: { en: 'Open', es: 'Pendiente' },
  payableAfter: { en: 'Payable after {date}', es: 'Se paga después del {date}' },
  newWork: { en: 'New work for you', es: 'Trabajo nuevo para usted' },
  newWorkNote: { en: 'take it or pass — no pressure', es: 'acéptelo o páselo — sin compromiso' },
  offerExpires: { en: 'Offer good through {date}', es: 'Oferta válida hasta el {date}' },
  signToAccept: { en: 'Sign to accept this work', es: 'Firmar para aceptar este trabajo' },
  pass: { en: 'Pass', es: 'Pasar' },
  orCallOffice: { en: 'or call the office:', es: 'o llame a la oficina:' },
  offerAccepted: { en: "✓ Accepted — we'll be in touch with the schedule.", es: '✓ Aceptado — le avisamos con el calendario.' },
  offerDeclined: { en: 'Passed — thanks for letting us know.', es: 'Pasado — gracias por avisarnos.' },
  declineWhy: { en: 'Tell us why (helps us fix it):', es: 'Díganos por qué (nos ayuda a mejorar):' },
  declineSend: { en: 'Send', es: 'Enviar' },
  workOrder: { en: 'Work order', es: 'Orden de trabajo' },
  underMsa: {
    en: 'This work order is performed under your Master Subcontract Agreement.',
    es: 'Esta orden de trabajo se realiza bajo su Contrato Maestro de Subcontratación.',
  },
  signAgreeLabel: { en: 'I agree to this work order.', es: 'Acepto esta orden de trabajo.' },
  signDisclosure: {
    en: 'By signing, you agree to perform this work for this price under your Master Subcontract Agreement.',
    es: 'Al firmar, usted acepta realizar este trabajo por este precio bajo su Contrato Maestro de Subcontratación.',
  },
  signSubmit: { en: 'Accept & sign', es: 'Aceptar y firmar' },
  paidToYou: { en: "What you've been paid", es: 'Lo que se le ha pagado' },
  last90: { en: 'last 90 days', es: 'últimos 90 días' },
  noPayments90: { en: 'No payments in the last 90 days.', es: 'Sin pagos en los últimos 90 días.' },
  colDate: { en: 'Date', es: 'Fecha' },
  colJob: { en: 'Job', es: 'Trabajo' },
  colNote: { en: 'Note', es: 'Nota' },
  colAmount: { en: 'Amount', es: 'Monto' },
  minusNote: {
    en: 'A minus amount is a deduction we went over with you first.',
    es: 'Un monto negativo es un descuento que ya revisamos con usted.',
  },
  traceMovedTo: { en: 'Moved to #{job} by the office', es: 'Movido a #{job} por la oficina' },
  traceMoved: { en: 'Moved to another job by the office', es: 'Movido a otro trabajo por la oficina' },
  traceRemoved: { en: 'Removed by the office', es: 'Eliminado por la oficina' },
  traceNote: { en: 'A crossed-out line is a payment the office moved or removed; it is not counted above.', es: 'Una línea tachada es un pago que la oficina movió o eliminó; no se cuenta arriba.' },
  earnedToDate: { en: 'Earned with Click to date', es: 'Ganado con Click hasta hoy' },
  paidToDate: { en: 'Paid to date', es: 'Pagado hasta hoy' },
  balanceOwed: { en: 'Balance owed to you', es: 'Saldo a su favor' },
  paperwork: { en: 'Your paperwork on file', es: 'Sus documentos en archivo' },
  paperworkNote: { en: 'so you never have to re-send it', es: 'para que nunca los vuelva a enviar' },
  noPaperwork: { en: 'Nothing on file yet — the office will send what needs signing.', es: 'Aún no hay documentos — la oficina le enviará lo que falte firmar.' },
  docSigned: { en: 'Signed {date}', es: 'Firmado el {date}' },
  docOnFile: { en: 'On file', es: 'En archivo' },
  docExpires: { en: 'Expires {date} — send us the renewal when you get it', es: 'Vence el {date} — envíenos la renovación cuando la tenga' },
  docExpired: { en: 'Expired {date} — please send us the renewal', es: 'Venció el {date} — por favor envíenos la renovación' },
  docNeedsSignature: { en: 'Needs your signature — takes about a minute', es: 'Falta su firma — toma un minuto' },
  signNow: { en: 'Sign now', es: 'Firmar ahora' },
  signAt: { en: '→ Sign online at:', es: '→ Firme en línea en:' },
  paperworkReassure: {
    en: "We keep these on every job's file so builders never hold up your payment over paperwork.",
    es: 'Guardamos estos documentos en el expediente de cada trabajo para que los constructores nunca detengan su pago por papeleo.',
  },
  yourPage: { en: 'Your page, any time', es: 'Su página, a cualquier hora' },
  yourPageBody: {
    en: 'Bookmark it or scan the code — it always shows your latest jobs, pay, and paperwork.',
    es: 'Guárdela o escanee el código — siempre muestra sus trabajos, pagos y documentos al día.',
  },
  footer: {
    en: 'This link is private to you · Questions? Call or text the office',
    es: 'Este enlace es privado para usted · ¿Preguntas? Llame o mande texto a la oficina',
  },
  couldNotOpenTitle: { en: "We couldn't open this page", es: 'No pudimos abrir esta página' },
  opening: { en: 'Opening your statement…', es: 'Abriendo su estado de cuenta…' },
  yourName: { en: 'Your name', es: 'Su nombre' },
  namePlaceholder: { en: 'Your full legal name', es: 'Su nombre legal completo' },
  cancel: { en: 'Cancel', es: 'Cancelar' },
  // ── Sub sheet stages (v2.2767): the tracker rail, its sentence, the sub's one button ──
  railWork: { en: 'Work', es: 'Trabajo' },
  railWalk: { en: 'Pre-inspection', es: 'Pre-inspección' },
  railCustomer: { en: 'Post-inspection: Trigger draw', es: 'Post-inspección: solicitar pago' },
  railPaid: { en: "You're paid", es: 'Le pagamos' },
  chipWalk: { en: 'Pre-inspection next', es: 'Sigue la pre-inspección' },
  chipCustomer: { en: 'Draw requested', es: 'Pago solicitado al cliente' },
  stageWorkingLine: {
    en: 'Finish the work, so we can call it in for inspection.',
    es: 'Termine el trabajo para que podamos pedir la inspección.',
  },
  stageWalkPortalLine: {
    en: "You told us the work's done {date}. We've called it in for inspection — a short punch list may come first.",
    es: 'Nos avisó que el trabajo quedó listo el {date}. Pedimos la inspección — puede haber una lista corta de detalles antes.',
  },
  stageWalkOfficeLine: {
    en: "Work's done — we've called it in for inspection.",
    es: 'Trabajo terminado — pedimos la inspección.',
  },
  stageCustomerLine: {
    en: 'Passed inspection{date}. Draw requested from the customer — their payment is the last thing between you and this money; with your documents current, it reaches you the day it lands.',
    es: 'Pasó la inspección{date}. Pedimos el pago al cliente — es lo único que falta; con sus documentos al día, le llega el mismo día que entra.',
  },
  workDoneButton: { en: '✓ My work here is done', es: '✓ Ya terminé este trabajo' },
  workDoneTitle: { en: 'Done with the work at {where}?', es: '¿Terminó el trabajo en {where}?' },
  workDoneBody: {
    en: "We'll call it in for inspection and move this toward payment. Anything we should know first?",
    es: 'Pediremos la inspección y avanzamos hacia su pago. ¿Algo que debamos saber antes?',
  },
  workDonePlaceholder: {
    en: 'e.g. Cleanout is behind the water heater — gate code 4471',
    es: 'p. ej. La limpieza está detrás del calentador — código del portón 4471',
  },
  workDoneConfirm: { en: '✓ Yes, ready for inspection', es: '✓ Sí, listo para la inspección' },
  workDoneNotYet: { en: 'Not yet', es: 'Todavía no' },
  workDoneFootnote: {
    en: "This tells our office today's date and your name — it doesn't change what you're owed.",
    es: 'Esto le avisa a la oficina la fecha de hoy y su nombre — no cambia lo que se le debe.',
  },
  workDoneThanks: {
    en: "Thanks — we'll call it in for inspection and let you know.",
    es: 'Gracias — pediremos la inspección y le avisamos.',
  },
  // v2.2854: the fourth dot — a sheet at Waiting on customer with a payable-after date
  chipQueued: { en: 'Queued for {day}', es: 'En la corrida del {day}' },
  chipQueuedNoDay: { en: 'Payment queued', es: 'Pago en cola' },
  stageQueuedLine: {
    en: 'Queued for the pay run — the date is right below.',
    es: 'En cola para la corrida de pago — la fecha está justo abajo.',
  },
  // The customer paid (punch list #388, step 2): the bill this sheet rides on is paid in full and the
  // office has not given the sheet a pay run day yet. The day and no amount; the payer is never named.
  chipCustomerPaid: { en: 'Customer paid {date}', es: 'El cliente pagó el {date}' },
  stageCustomerPaidLead: { en: 'The customer paid on {date}.', es: 'El cliente pagó el {date}.' },
  stageCustomerPaidNext: {
    en: 'Your payment is next. We will give it a pay run day.',
    es: 'Su pago es el siguiente. Le pondremos su fecha de pago.',
  },
  stageCustomerPaidNextHeld: { en: 'Your payment is next.', es: 'Su pago es el siguiente.' },
  payHoldLabel: { en: 'On hold:', es: 'En espera:' },
  // The usual pay time (punch list #388, step 3): one line under the waiting sentence, for a payer with five
  // payments in the last 12 months. Weeks and the word usually; never days, never the payer's name. The owner
  // read the three forms in both languages on 2026-11-18.
  usualPayRange: {
    en: 'This customer usually pays {lo} to {hi} weeks after we ask.',
    es: 'Este cliente suele pagar de {lo} a {hi} semanas después de que se lo pedimos.',
  },
  usualPayAbout: {
    en: 'This customer usually pays about {n} weeks after we ask.',
    es: 'Este cliente suele pagar unas {n} semanas después de que se lo pedimos.',
  },
  usualPayWithin: {
    en: 'This customer usually pays within a week after we ask.',
    es: 'Este cliente suele pagar en menos de una semana después de que se lo pedimos.',
  },
  // ── Sheet work orders (v2.2789): exclusions, referenced documents, confirmations, the signed record ──
  exclusionsLabel: { en: 'Not included', es: 'No incluido' },
  attachedByReference: { en: 'Also part of this work order', es: 'También forma parte de esta orden' },
  versionOf: { en: 'v. {date}', es: 'versión del {date}' },
  expiresOnShort: { en: 'expires {date}', es: 'vence el {date}' },
  bondFurnished: { en: 'Performance and payment bond furnished by you.', es: 'Fianza de cumplimiento y pago a su cargo.' },
  specialProvisionsLabel: { en: 'Special provisions', es: 'Condiciones especiales' },
  confirmBeforeSigning: { en: 'Please confirm', es: 'Por favor confirme' },
  acksMissing: { en: 'Tick every box above before signing.', es: 'Marque todas las casillas antes de firmar.' },
  signDisclosureRefs: {
    en: 'By signing, you agree to perform this scope for this price under your Master Subcontract Agreement and the documents listed above ({refs}).',
    es: 'Al firmar, usted acepta realizar este alcance por este precio bajo su Contrato Maestro de Subcontratación y los documentos listados arriba ({refs}).',
  },
  whatYouAgreedTo: { en: 'What you agreed to', es: 'Lo que usted aceptó' },
  signedOnBy: { en: 'Signed {date}', es: 'Firmado el {date}' },
  youConfirmed: { en: 'You confirmed', es: 'Usted confirmó' },
  // v2.2928 — picking a start inside the window
  pickTitle: { en: 'Pick your start day', es: 'Elija su día de inicio' },
  pickWindow: { en: "We'd like this done between {start} and {end}.", es: 'Queremos que se haga entre el {start} y el {end}.' },
  pickDays: { en: 'It takes about {n} working days — tap the day you can start.', es: 'Toma unos {n} días hábiles — toque el día en que puede empezar.' },
  pickDaysOne: { en: 'It takes about a day — tap the day you can do it.', es: 'Toma como un día — toque el día en que puede hacerlo.' },
  pickAnyDay: { en: 'Tap the day you can start.', es: 'Toque el día en que puede empezar.' },
  pickYours: { en: 'Your pick: {start} – {end}', es: 'Su elección: {start} – {end}' },
  pickRequired: { en: 'Pick a start day first.', es: 'Primero elija un día de inicio.' },
  cantDoDays: { en: "Can't do any of these days", es: 'No puedo ninguno de estos días' },
  cantDoWhy: { en: 'When could you? (optional)', es: '¿Cuándo podría? (opcional)' },
  cantDoSend: { en: 'Tell the office', es: 'Avisar a la oficina' },
  cantDoSent: { en: 'Thanks — the office will offer other days.', es: 'Gracias — la oficina le ofrecerá otros días.' },
  offerAcceptedDates: { en: '✓ Accepted for {start} – {end}. See you then.', es: '✓ Aceptado para el {start} – {end}. Nos vemos.' },
  yourDates: { en: 'Your dates', es: 'Sus fechas' },
  yourDatesMove: { en: 'You can move this inside {start} – {end} until {date}.', es: 'Puede moverlo dentro del {start} – {end} hasta el {date}.' },
  yourDatesFixed: { en: 'Too close to move it here — call us if something changes.', es: 'Ya está muy cerca para moverlo aquí — llámenos si algo cambia.' },
  yourDatesOffice: { en: 'Set by the office — call us to move it.', es: 'Fijado por la oficina — llámenos para moverlo.' },
  change: { en: 'Change', es: 'Cambiar' },
  pickConfirm: { en: 'Confirm new dates', es: 'Confirmar nuevas fechas' },
  pickMoved: { en: '✓ Moved — the office has your new dates.', es: '✓ Movido — la oficina ya tiene sus nuevas fechas.' },
  // v2.2930 — Your days
  yourDays: { en: 'Your days', es: 'Sus días' },
  yourDaysHint: { en: "tap a day to see where you'll be", es: 'toque un día para ver dónde estará' },
  dayOff: { en: 'off', es: 'libre' },
  dayJobs: { en: '{n}', es: '{n}' },
  daySheetJobs: { en: '{n} job', es: '{n} trabajo' },
  daySheetJobsPlural: { en: '{n} jobs', es: '{n} trabajos' },
  daySheetOff: { en: 'day off', es: 'día libre' },
  daySheetNothing: { en: 'nothing yet', es: 'nada todavía' },
  daySheetEmpty: { en: "The office hasn't put you anywhere this day. Mark it off if you can't work, and they won't offer it.", es: 'La oficina no le ha asignado nada este día. Márquelo libre si no puede trabajar y no se lo ofrecerán.' },
  daySheetIsOff: { en: "You've marked this day off. The office board shows it, so nobody offers you work here.", es: 'Marcó este día libre. El tablero de la oficina lo muestra, así que nadie le ofrecerá trabajo ese día.' },
  markOff: { en: 'Mark this day off', es: 'Marcar este día libre' },
  takeBack: { en: 'Take this day back', es: 'Recuperar este día' },
  bookedWarn: { en: "You're booked — marking it off tells the office to move it.", es: 'Tiene trabajo ese día — marcarlo libre le avisa a la oficina para moverlo.' },
  yourDatesTag: { en: 'your dates', es: 'sus fechas' },
  setByOffice: { en: 'set by the office', es: 'fijado por la oficina' },
  mapLink: { en: 'Map ›', es: 'Mapa ›' },
  close: { en: 'Close', es: 'Cerrar' },
  legendBooked: { en: 'Booked with us', es: 'Con trabajo' },
  legendOff: { en: 'Day off', es: 'Día libre' },
  yourDaysFoot: { en: "Days off show on the office board so they won't offer you work on them.", es: 'Los días libres aparecen en el tablero de la oficina para que no le ofrezcan trabajo esos días.' },
  markedOff: { en: 'Marked off', es: 'Marcado libre' },
  dayTakenBack: { en: 'Day taken back', es: 'Día recuperado' },
  // v2.2931 — their part, their percent
  howFar: { en: 'How far along is your part?', es: '¿Qué tan avanzada va su parte?' },
  progressNotePlaceholder: { en: 'Anything we should know? (optional)', es: '¿Algo que debamos saber? (opcional)' },
  underHundred: { en: 'Anything under 100% just keeps us posted — we keep waiting on you.', es: 'Menos de 100% solo nos mantiene al tanto — seguimos esperándolo.' },
  hundredTells: { en: '100% is what tells us to call it in.', es: 'El 100% es lo que nos dice que pidamos la inspección.' },
  hundredMeans: { en: '100% means finished. We call it in for inspection and the card moves to Pre-inspection.', es: '100% significa terminado. Pedimos la inspección y la tarjeta pasa a Pre-inspección.' },
  sendProgress: { en: 'Send to office · {n}% along, still working', es: 'Enviar a la oficina · {n}% avanzado, sigo trabajando' },
  sendNote: { en: 'Send note to office', es: 'Enviar nota a la oficina' },
  sendDone: { en: '✓ Send to office · work is done', es: '✓ Enviar a la oficina · trabajo terminado' },
  progressSent: { en: "Sent · {n}% — we'll keep waiting on you.", es: 'Enviado · {n}% — seguimos esperándolo.' },
  noteSent: { en: 'Sent to the office.', es: 'Enviado a la oficina.' },
  lastReported: { en: 'last reported {date}', es: 'último reporte el {date}' },
  // v2.2934 — a change request from the office
  changeRequested: { en: 'The office needs new dates', es: 'La oficina necesita nuevas fechas' },
  changeRequestedBody: { en: 'Pick a start inside {start} – {end} and confirm.', es: 'Elija un inicio entre el {start} y el {end} y confirme.' },
  // v2.7597 (punch list #371) — the Statements view. The owner reads the Spanish before it ships (the card's call 5).
  viewToday: { en: 'Today', es: 'Hoy' },
  viewStatements: { en: 'Statements', es: 'Estados' },
  statementsTitle: { en: 'Your statements', es: 'Sus estados de cuenta' },
  stillOpen: { en: 'Still open', es: 'Pendiente' },
  soaTitle: { en: 'Statement of account', es: 'Estado de cuenta' },
  soaToDate: { en: 'To date, live', es: 'Al día de hoy' },
  soaStillOpenWord: { en: 'still open', es: 'pendiente' },
  soaLastPayment: { en: 'last payment {amount} on {date}', es: 'último pago {amount} el {date}' },
  soaNothingOpen: { en: 'Nothing is open with you.', es: 'No tiene nada pendiente.' },
  soaPeriodOpen: { en: 'still open on {date}: {amount}', es: 'pendiente al {date}: {amount}' },
  saveAsPdf: { en: 'Save as PDF', es: 'Guardar como PDF' },
  pickDates: { en: 'Pick dates', es: 'Elegir fechas' },
  toDateButton: { en: 'To date', es: 'Al día de hoy' },
  dateFrom: { en: 'From', es: 'Desde' },
  dateTo: { en: 'To', es: 'Hasta' },
  datesNotAPeriod: { en: 'Pick a start that is not after the end, and no day past today.', es: 'Elija un inicio que no sea posterior al final, y ningún día después de hoy.' },
  workStatements: { en: 'Work statements', es: 'Constancias de trabajo' },
  workStatementsNote: { en: 'one for each piece of work', es: 'una por cada trabajo' },
  noWorkStatements: { en: 'A statement shows here for each piece of work the office writes up for you.', es: 'Aquí aparece una constancia por cada trabajo que la oficina registra para usted.' },
  wsLine: { en: 'Comes to {total} · paid {paid}', es: 'Total {total} · pagado {paid}' },
  wsNothingPaid: { en: 'Comes to {total} · nothing paid', es: 'Total {total} · nada pagado' },
  wsOpen: { en: '{amount} open', es: '{amount} pendiente' },
  wsChanged: { en: "Changed since the office's copy of {date}", es: 'Cambió desde la copia de la oficina del {date}' },
  paymentsTitle: { en: 'Payments', es: 'Pagos' },
  paymentsNote: { en: 'one for each check or transfer', es: 'uno por cada cheque o transferencia' },
  noPaymentsYet: { en: 'Each payment shows here the day the office records it.', es: 'Cada pago aparece aquí el día que la oficina lo registra.' },
  payRecorded: { en: 'recorded {date}', es: 'registrado el {date}' },
  payNoDate: { en: 'no date', es: 'sin fecha' },
  payApplied: { en: '{amount} on {statement}', es: '{amount} a {statement}' },
  payCreditKept: { en: '{amount} kept as your credit', es: '{amount} queda como su crédito' },
  payBeforeNumbers: { en: 'recorded before payments had numbers', es: 'registrado antes de que los pagos tuvieran número' },
  sheetOf: { en: 'Sheet of {date}', es: 'Hoja del {date}' },
  sheetNoDate: { en: 'Sheet with no date', es: 'Hoja sin fecha' },
  receivedOn: { en: 'Received {date}', es: 'Recibido el {date}' },
  pdfPress: { en: 'PDF', es: 'PDF' },
  makingPdf: { en: 'Making the PDF…', es: 'Preparando el PDF…' },
  pdfFailed: { en: 'The PDF could not be made. Try again, or call the office.', es: 'No se pudo preparar el PDF. Intente de nuevo o llame a la oficina.' },
  pdfInEnglish: { en: 'The PDFs are in English.', es: 'Los PDF están en inglés.' },
  checkingTitle: { en: 'The office is checking your statements.', es: 'La oficina está revisando sus estados de cuenta.' },
  checkingCall: { en: 'Call the office if you need a figure today', es: 'Llame a la oficina si necesita una cifra hoy' },
  sharedOne: { en: 'One job you share with someone else is on Today only.', es: 'Un trabajo que comparte con otra persona aparece solo en Hoy.' },
  sharedMany: { en: '{count} jobs you share with someone else are on Today only.', es: '{count} trabajos que comparte con otra persona aparecen solo en Hoy.' },
  // v2.7609 (punch list #371) — Got it and Something is wrong. The owner reads the Spanish before it ships (call 5).
  gotIt: { en: 'Got it', es: 'Ya lo recibí' },
  gotItQuestion: { en: 'Did this payment reach you?', es: '¿Le llegó este pago?' },
  gotItDetail: { en: '{amount} by {how}, sent {date}.', es: '{amount} por {how}, enviado el {date}.' },
  gotItDetailNoHow: { en: '{amount}, sent {date}.', es: '{amount}, enviado el {date}.' },
  gotItMeans: { en: 'This tells the office the money arrived. It is not a release or a waiver of any lien right.', es: 'Esto le avisa a la oficina que el dinero llegó. No es una liberación ni una renuncia a ningún derecho de gravamen.' },
  gotItYes: { en: 'Yes, I got it', es: 'Sí, lo recibí' },
  gotItNotYet: { en: 'Not yet', es: 'Todavía no' },
  // Confirm a work statement (punch list #350, PR 7). Drawn only while SUB_PAPER_CONFIRM_LIVE is on. What a confirm
  // means is counsel's sentence, printed as the paper prints it, so no word here says what it means.
  confirmStatement: { en: 'Confirm', es: 'Confirmar' },
  confirmQuestion: { en: 'Confirm this work statement?', es: '¿Confirma esta constancia de trabajo?' },
  confirmDetail: { en: '{number} comes to {amount}.', es: '{number} suma {amount}.' },
  confirmNotForPay: { en: 'You are paid the same whether or not you confirm.', es: 'Le pagan igual, confirme o no.' },
  confirmYes: { en: 'Yes, I confirm it', es: 'Sí, la confirmo' },
  confirmedOn: { en: 'Confirmed {date}', es: 'Confirmada el {date}' },
  confirmedBefore: { en: 'You confirmed an earlier copy on {date}. This one has changed since.', es: 'Confirmó una copia anterior el {date}. Esta cambió desde entonces.' },
  somethingWrong: { en: 'Something is wrong', es: 'Algo está mal' },
  wrongTitle: { en: 'Tell the office what looks wrong', es: 'Dígale a la oficina qué se ve mal' },
  wrongAbout: { en: 'About {what}.', es: 'Sobre {what}.' },
  wrongPlaceholder: { en: 'What looks wrong?', es: '¿Qué se ve mal?' },
  wrongSend: { en: 'Send to the office', es: 'Enviar a la oficina' },
  cancelPress: { en: 'Cancel', es: 'Cancelar' },
  wrongSent: { en: 'Sent to the office. Nothing on the statement changes. The office reads the note and answers you.', es: 'Enviado a la oficina. Nada cambia en el estado. La oficina lee la nota y le responde.' },
  youTold: { en: 'You told the office on {date}.', es: 'Le avisó a la oficina el {date}.' },
  sendingAnswer: { en: 'Sending…', es: 'Enviando…' },
  thePaymentOf: { en: 'the payment of {date}', es: 'el pago del {date}' },
  // Two of the function's refusals, said in the page's own words.
  // Miles (punch list #500): the card for a contractor who gets a pay stub.
  milesTitle: { en: 'Miles you drove for us', es: 'Millas que manejó para nosotros' },
  milesWeek: { en: '{from} to {to}', es: '{from} al {to}' },
  milesHint: { en: 'Type the miles you drove for our jobs that week. They print on your pay stub for your own tax records. They are not part of pay.', es: 'Escriba las millas que manejó para nuestros trabajos esa semana. Salen en su talón de pago para sus propios registros de impuestos. No son parte del pago.' },
  milesBox: { en: 'Miles that week', es: 'Millas de esa semana' },
  milesReport: { en: 'Report {n} miles', es: 'Reportar {n} millas' },
  milesReportOne: { en: 'Report 1 mile', es: 'Reportar 1 milla' },
  milesReportBare: { en: 'Report miles', es: 'Reportar millas' },
  milesNone: { en: 'No miles this week', es: 'Sin millas esta semana' },
  milesReported: { en: 'You reported {n} miles on {day}.', es: 'Usted reportó {n} millas el {day}.' },
  milesReportedOne: { en: 'You reported 1 mile on {day}.', es: 'Usted reportó 1 milla el {day}.' },
  milesReportedNone: { en: 'You said no miles for that week, on {day}.', es: 'Usted dijo que no hubo millas esa semana, el {day}.' },
  milesChange: { en: 'Change', es: 'Cambiar' },
  milesCancel: { en: 'Cancel', es: 'Cancelar' },
  milesClosed: { en: 'That week’s pay stub is made, so its miles can no longer be changed. Call the office about a mistake.', es: 'El talón de pago de esa semana ya está hecho, así que sus millas ya no se pueden cambiar. Llame a la oficina si hay un error.' },
  milesRefuseBlank: { en: 'Type the miles you drove for us that week.', es: 'Escriba las millas que manejó para nosotros esa semana.' },
  milesRefuseNotWhole: { en: 'Type the miles as a whole number, like 212.', es: 'Escriba las millas como un número entero, como 212.' },
  milesRefuseZero: { en: 'For a week with no miles, press No miles this week.', es: 'Para una semana sin millas, oprima Sin millas esta semana.' },
  milesRefuseTooMany: { en: 'A week takes at most 9,999 miles. Call the office about a longer week.', es: 'Una semana acepta 9,999 millas como máximo. Llame a la oficina si fue una semana más larga.' },
  milesRefuseNotAsked: { en: 'Miles are asked of a contractor who gets a pay stub from us.', es: 'Las millas se piden a un contratista que recibe un talón de pago de nosotros.' },
  milesRefuseWrongWeek: { en: 'This page is out of date. Open your page again to report miles.', es: 'Esta página no está al día. Abra su página otra vez para reportar millas.' },
  milesOfficeLooking: { en: 'This is the office looking at the page. Only the contractor can report miles, from their own link.', es: 'Esta es la oficina viendo la página. Solo el contratista puede reportar millas, desde su propio enlace.' },
  answerOfficeLooking: { en: 'This is the office looking at the page. Only the sub can answer, from their own link.', es: 'Esta es la oficina viendo la página. Solo el subcontratista puede responder, desde su propio enlace.' },
  answerTooManyNotes: { en: 'You have sent the office several notes today. Please call the office about anything more.', es: 'Hoy ya envió varias notas a la oficina. Llame a la oficina para cualquier otra cosa.' },
} as const

export type SubPortalStringKey = keyof typeof STRINGS

/** Look up a string; `{tokens}` interpolate from vars. */
export function subPortalT(
  lang: SubPortalLang,
  key: SubPortalStringKey,
  vars?: Record<string, string>,
): string {
  let out: string = STRINGS[key][lang]
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      out = out.split(`{${k}}`).join(v)
    }
  }
  return out
}

const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTHS_ES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

/** "2026-09-05" → "Sep 5, 2026" / "5 sep 2026". Bad input echoes back. */
export function formatSubPortalDate(ymd: string | null, lang: SubPortalLang): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((ymd ?? '').trim())
  if (!m) return ymd ?? ''
  const year = Number(m[1])
  const monthIdx = Number(m[2]) - 1
  const day = Number(m[3])
  const month = (lang === 'es' ? MONTHS_ES : MONTHS_EN)[monthIdx]
  if (!month) return ymd ?? ''
  return lang === 'es' ? `${day} ${month} ${year}` : `${month} ${day}, ${year}`
}

const DAY_EN: Record<string, string> = {
  sunday: 'Sunday', monday: 'Monday', tuesday: 'Tuesday', wednesday: 'Wednesday',
  thursday: 'Thursday', friday: 'Friday', saturday: 'Saturday',
}
const DAY_ES: Record<string, string> = {
  sunday: 'domingo', monday: 'lunes', tuesday: 'martes', wednesday: 'miércoles',
  thursday: 'jueves', friday: 'viernes', saturday: 'sábado',
}

/** Pay-run day name for copy ("Friday" / "viernes"); null when unset. */
export function formatPayRunDay(day: string | null, lang: SubPortalLang): string | null {
  const key = (day ?? '').trim().toLowerCase()
  return (lang === 'es' ? DAY_ES : DAY_EN)[key] ?? null
}

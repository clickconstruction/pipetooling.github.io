/**
 * The words a template email falls back to when Settings → Templates holds no saved row (`invite-user` and
 * `send-sign-in-email` carry the same strings; `teamSampleEmails.test.ts` reads their source to keep these in
 * step). The workflow default is the sample's own: the seeded rows are the source of truth there and are always
 * present in prod. They live apart from the sample builders (`teamSampleEmails.ts`, which hands them on) so a
 * screen that previews one email, such as the invite window, reads them without loading every sample.
 */
export const TEAM_TEMPLATE_DEFAULTS: Record<string, { subject: string; body: string }> = {
  invitation: {
    subject: 'Invitation to join ClickTooling',
    body: "Hi {{name}},\n\nYou've been invited to join ClickTooling as a {{role}}. Click the link below to set up your account:\n\n{{link}}\n\nIf you didn't expect this invitation, you can safely ignore this email.",
  },
  sign_in: {
    subject: 'Sign in to ClickTooling',
    body: "Hi {{name}},\n\nClick the link below to sign in to your ClickTooling account:\n\n{{link}}\n\nIf you didn't request this sign-in link, you can safely ignore this email.",
  },
  stage_assigned_started: {
    subject: '{{stage_name}} assigned to you — {{project_name}}',
    body: 'Hi {{name}},\n\n{{assigned_to_name}} assigned you {{stage_name}} on {{project_name}}.\n\nOpen the workflow: {{workflow_link}}',
  },
}

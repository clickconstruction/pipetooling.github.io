export const briefTool = {
  name: 'get_job_case_brief',
  description:
    'Read a ClickTooling job, finances, parties, bids, evidence, Legal and Lien desks, eligible Workspace mailbox hits, communications, responsibilities and unresolved issues. Use for a job dispute or deadline. Always report coverage_report and gaps. Use search_job_evidence for excerpts, original references and incremental investigations. Include verification in parts for a fresh check of Texas parcels and USPS status using job-linked map coordinates, parcel IDs and tracking numbers. Use changes_only to start or compare a private checkpoint for the same parts. No business writes.',
  inputSchema: {
    type: 'object',
    required: ['job_id'],
    additionalProperties: false,
    properties: {
      job_id: {
        description: 'Exact job UUID from find_job or a unique job number.',
        anyOf: [
          { type: 'string', maxLength: 36 },
          { type: 'integer', minimum: 1 },
        ],
      },
      changes_only: {
        type: 'boolean',
        description:
          'True returns changed sections with outstanding risks after a first full baseline. False saves a full comparison. Omit for no checkpoint.',
      },
      parts: {
        type: 'array',
        items: {
          type: 'string',
          enum: [
            'files',
            'legal',
            'mail',
            'activity',
            'finance',
            'verification',
          ],
        },
        uniqueItems: true,
      },
    },
  },
  annotations: {
    title: 'Review a ClickTooling job',
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: true,
  },
}

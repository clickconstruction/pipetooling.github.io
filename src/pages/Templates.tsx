import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { isOwnerOrDev } from '../lib/doorRoles'
import { useAuth } from '../hooks/useAuth'
import { useConfirmDialog } from '../contexts/ConfirmDialogContext'

type Template = { id: string; name: string; description: string | null }
type TemplateStep = { id: string; template_id: string; sequence_order: number; name: string }
type UserRole = 'dev' | 'master_technician' | 'assistant'

export default function Templates() {
  const { user: authUser } = useAuth()
  const confirmDialog = useConfirmDialog()
  const [myRole, setMyRole] = useState<UserRole | null>(null)
  const [templates, setTemplates] = useState<Template[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [workflowModal, setWorkflowModal] = useState<{ templateId: string; templateName: string } | null>(null)
  const [workflowSteps, setWorkflowSteps] = useState<TemplateStep[]>([])
  const [workflowStepsLoading, setWorkflowStepsLoading] = useState(false)
  const [newStepName, setNewStepName] = useState('')
  const [addingStep, setAddingStep] = useState(false)
  const [deletingStepId, setDeletingStepId] = useState<string | null>(null)
  const [editingStepId, setEditingStepId] = useState<string | null>(null)
  const [editingStepName, setEditingStepName] = useState('')
  const [updatingStepId, setUpdatingStepId] = useState<string | null>(null)

  async function loadRoleAndTemplates() {
    if (!authUser?.id) {
      setLoading(false)
      return
    }
    const { data: me, error: eMe } = await supabase
      .from('users')
      .select('role')
      .eq('id', authUser.id)
      .single()
    if (eMe) {
      setError(eMe.message)
      setLoading(false)
      return
    }
    const role = (me as { role: UserRole } | null)?.role ?? null
    setMyRole(role)
    // Punch list #188 row 70 (v2.6763): the project workflow templates are the owner's process, so he edits them with a dev.
    if (!isOwnerOrDev(role)) {
      setLoading(false)
      return
    }
    const { data: list, error: eList } = await supabase
      .from('workflow_templates')
      .select('id, name, description')
      .order('name')
    if (eList) setError(eList.message)
    else setTemplates((list as Template[]) ?? [])
    setLoading(false)
  }

  useEffect(() => {
    loadRoleAndTemplates()
  }, [authUser?.id])

  function openAdd() {
    setEditingId(null)
    setName('')
    setDescription('')
    setFormOpen(true)
    setError(null)
  }

  function openEdit(t: Template) {
    setEditingId(t.id)
    setName(t.name)
    setDescription(t.description ?? '')
    setFormOpen(true)
    setError(null)
  }

  function closeForm() {
    setFormOpen(false)
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    if (editingId) {
      const { error: e } = await supabase
        .from('workflow_templates')
        .update({ name: name.trim(), description: description.trim() || null })
        .eq('id', editingId)
      if (e) setError(e.message)
      else {
        setTemplates((prev) =>
          prev.map((t) => (t.id === editingId ? { ...t, name: name.trim(), description: description.trim() || null } : t))
        )
        closeForm()
      }
    } else {
      const { data, error: e } = await supabase
        .from('workflow_templates')
        .insert({ name: name.trim(), description: description.trim() || null })
        .select('id, name, description')
        .single()
      if (e) setError(e.message)
      else if (data) {
        setTemplates((prev) => [...prev, data as Template].sort((a, b) => a.name.localeCompare(b.name)))
        closeForm()
      }
    }
    setSaving(false)
  }

  async function deleteTemplate(id: string) {
    if (!(await confirmDialog({ message: 'Delete this template? Its steps will also be removed.', confirmLabel: 'Delete', danger: true }))) return
    setDeletingId(id)
    setError(null)
    await supabase.from('workflow_template_steps').delete().eq('template_id', id)
    const { error: e } = await supabase.from('workflow_templates').delete().eq('id', id)
    if (e) setError(e.message)
    else setTemplates((prev) => prev.filter((t) => t.id !== id))
    setDeletingId(null)
  }

  async function openWorkflow(t: Template) {
    setWorkflowModal({ templateId: t.id, templateName: t.name })
    setWorkflowSteps([])
    setNewStepName('')
    setError(null)
    setWorkflowStepsLoading(true)
    const { data } = await supabase.from('workflow_template_steps').select('id, template_id, sequence_order, name').eq('template_id', t.id).order('sequence_order', { ascending: true })
    setWorkflowSteps((data as TemplateStep[]) ?? [])
    setWorkflowStepsLoading(false)
  }

  function closeWorkflow() {
    setWorkflowModal(null)
  }

  async function addWorkflowStep(e: React.FormEvent) {
    e.preventDefault()
    if (!workflowModal || !newStepName.trim()) return
    setAddingStep(true)
    setError(null)
    const maxOrder = workflowSteps.length === 0 ? 0 : Math.max(...workflowSteps.map((s) => s.sequence_order))
    const { data, error: err } = await supabase
      .from('workflow_template_steps')
      .insert({ template_id: workflowModal.templateId, sequence_order: maxOrder + 1, name: newStepName.trim() })
      .select('id, template_id, sequence_order, name')
      .single()
    setAddingStep(false)
    if (err) setError(err.message)
    else if (data) {
      setWorkflowSteps((prev) => [...prev, data as TemplateStep].sort((a, b) => a.sequence_order - b.sequence_order))
      setNewStepName('')
    }
  }

  async function deleteWorkflowStep(stepId: string) {
    if (!(await confirmDialog({ message: 'Remove this step from the template?', confirmLabel: 'Remove', danger: true }))) return
    setDeletingStepId(stepId)
    setError(null)
    const { error: err } = await supabase.from('workflow_template_steps').delete().eq('id', stepId)
    if (err) setError(err.message)
    else setWorkflowSteps((prev) => prev.filter((s) => s.id !== stepId))
    setDeletingStepId(null)
  }

  function startEditStep(step: TemplateStep) {
    setEditingStepId(step.id)
    setEditingStepName(step.name)
    setError(null)
  }

  function cancelEditStep() {
    setEditingStepId(null)
    setEditingStepName('')
  }

  async function saveEditStep(stepId: string) {
    if (!editingStepName.trim()) {
      setError('Step name cannot be empty')
      return
    }
    setUpdatingStepId(stepId)
    setError(null)
    const { error: err } = await supabase.from('workflow_template_steps').update({ name: editingStepName.trim() }).eq('id', stepId)
    if (err) setError(err.message)
    else {
      setWorkflowSteps((prev) => prev.map((s) => (s.id === stepId ? { ...s, name: editingStepName.trim() } : s)))
      cancelEditStep()
    }
    setUpdatingStepId(null)
  }

  async function copyTemplateStep(step: TemplateStep) {
    if (!workflowModal) return
    setError(null)
    const currentStep = workflowSteps.find((s) => s.id === step.id)
    if (!currentStep) return
    
    // Insert after current step
    const newOrder = currentStep.sequence_order + 1
    
    // Increment sequence_order for all steps that come after
    const stepsToUpdate = workflowSteps.filter((s) => s.sequence_order >= newOrder)
    for (const s of stepsToUpdate) {
      await supabase
        .from('workflow_template_steps')
        .update({ sequence_order: s.sequence_order + 1 })
        .eq('id', s.id)
    }

    // Keep local state in sync (so UI shows the copy directly below)
    setWorkflowSteps((prev) =>
      prev.map((s) => (s.sequence_order >= newOrder ? { ...s, sequence_order: s.sequence_order + 1 } : s))
    )
    
    const { data, error: err } = await supabase
      .from('workflow_template_steps')
      .insert({ template_id: workflowModal.templateId, sequence_order: newOrder, name: step.name })
      .select('id, template_id, sequence_order, name')
      .single()
    
    if (err) {
      setError(err.message)
    } else if (data) {
      setWorkflowSteps((prev) => [...prev, data as TemplateStep].sort((a, b) => a.sequence_order - b.sequence_order))
    }
  }

  async function copyTemplate() {
    if (!editingId) return
    const template = templates.find((t) => t.id === editingId)
    if (!template) return
    
    setSaving(true)
    setError(null)
    
    // Create new template with copied name and description
    const { data: newTemplate, error: templateErr } = await supabase
      .from('workflow_templates')
      .insert({ name: `${template.name} (copy)`, description: template.description })
      .select('id, name, description')
      .single()
    
    if (templateErr) {
      setError(templateErr.message)
      setSaving(false)
      return
    }
    
    // Copy all steps from the original template
    const { data: originalSteps, error: stepsErr } = await supabase
      .from('workflow_template_steps')
      .select('sequence_order, name')
      .eq('template_id', editingId)
      .order('sequence_order', { ascending: true })
    
    if (stepsErr) {
      setError(stepsErr.message)
      setSaving(false)
      return
    }
    
    if (originalSteps && originalSteps.length > 0) {
      for (const step of originalSteps) {
        const { error: stepErr } = await supabase
          .from('workflow_template_steps')
          .insert({
            template_id: (newTemplate as Template).id,
            sequence_order: step.sequence_order,
            name: step.name,
          })
        
        if (stepErr) {
          setError(stepErr.message)
          setSaving(false)
          return
        }
      }
    }
    
    // Refresh templates list
    await loadRoleAndTemplates()
    setSaving(false)
    closeForm()
    
    // Open the new template for editing
    if (newTemplate) {
      openEdit(newTemplate as Template)
    }
  }

  if (loading) return <p>Loading...</p>
  if (error && !myRole) return <p style={{ color: 'var(--text-red-700)' }}>{error}</p>
  if (!isOwnerOrDev(myRole))
    return <p style={{ marginBottom: '1.5rem' }}>Only the owner and a dev can edit templates.</p>

  return (
    <div>
      <h1 style={{ marginBottom: '1rem' }}>Templates</h1>
      <p style={{ color: 'var(--text-muted)', marginBottom: '1rem' }}>
        Workflow templates are used when creating project workflows from a template. Only owners can add, edit, and delete templates.
      </p>
      <div style={{ marginBottom: '1rem' }}>
        <button type="button" onClick={openAdd} style={{ padding: '0.5rem 1rem', background: '#2563eb', color: 'white', border: 'none', borderRadius: 6 }}>
          Add template
        </button>
      </div>
      {error && <p style={{ color: 'var(--text-red-700)', marginBottom: '1rem' }}>{error}</p>}
      {templates.length === 0 ? (
        <p>No templates yet. Add one to use when creating workflows from a template.</p>
      ) : (
        <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {templates.map((t) => (
            <li
              key={t.id}
              style={{
                padding: '0.75rem 0',
                borderBottom: '1px solid var(--border)',
                display: 'flex',
                justifyContent: 'space-between',
                  alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem',
              }}
            >
              <div>
                <div style={{ fontWeight: 500 }}>{t.name}</div>
                {t.description && <div style={{ fontSize: '0.875rem', color: 'var(--text-muted)', marginTop: 2 }}>{t.description}</div>}
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <button type="button" onClick={() => openWorkflow(t)} style={{ padding: '4px 8px', fontSize: '0.875rem' }}>
                  Edit steps
                </button>
                <button type="button" onClick={() => openEdit(t)} style={{ padding: '4px 8px', fontSize: '0.875rem' }}>
                  Edit details
                </button>
                <button
                  type="button"
                  onClick={() => deleteTemplate(t.id)}
                  disabled={deletingId === t.id}
                  style={{ padding: '4px 8px', fontSize: '0.875rem', color: 'var(--text-red-700)' }}
                >
                  {deletingId === t.id ? 'Deleting...' : 'Delete'}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {formOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 710, paddingTop: 'var(--app-top-chrome, 0px)' }}>
          <div role="dialog" aria-modal="true" style={{ background: 'var(--surface)', padding: '1.5rem', borderRadius: 8, minWidth: 320 }}>
            <h2 style={{ marginTop: 0 }}>{editingId ? 'Edit template' : 'Add template'}</h2>
            <form onSubmit={handleSave}>
              <div style={{ marginBottom: '1rem' }}>
                <label htmlFor="tpl-name" style={{ display: 'block', marginBottom: 4 }}>Name *</label>
                <input
                  id="tpl-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  disabled={saving}
                  style={{ width: '100%', padding: '0.5rem' }}
                />
              </div>
              <div style={{ marginBottom: '1rem' }}>
                <label htmlFor="tpl-desc" style={{ display: 'block', marginBottom: 4 }}>Description (optional)</label>
                <textarea
                  id="tpl-desc"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  disabled={saving}
                  rows={3}
                  style={{ width: '100%', padding: '0.5rem' }}
                />
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save'}</button>
                {editingId && (
                  <button type="button" onClick={copyTemplate} disabled={saving} style={{ background: '#2563eb', color: 'white', border: 'none', borderRadius: 4 }}>
                    Copy
                  </button>
                )}
                <button type="button" onClick={closeForm} disabled={saving}>Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {workflowModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 710, paddingTop: 'var(--app-top-chrome, 0px)' }}>
          <div role="dialog" aria-modal="true" style={{ background: 'var(--surface)', padding: '1.5rem', borderRadius: 8, minWidth: 360, maxWidth: 480, maxHeight: 'min(80vh, 100%)', overflow: 'auto' }}>
            <h2 style={{ marginTop: 0 }}>Workflow: {workflowModal.templateName}</h2>
            <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>These steps are copied when a project uses &quot;Add workflow from template&quot; on the New project form.</p>
            <form onSubmit={addWorkflowStep} style={{ marginBottom: '1rem', display: 'flex', gap: '0.5rem' }}>
              <input
                type="text"
                value={newStepName}
                onChange={(e) => setNewStepName(e.target.value)}
                placeholder="Step name"
                disabled={addingStep}
                style={{ flex: 1, padding: '0.5rem' }}
              />
              <button type="submit" disabled={addingStep || !newStepName.trim()}>{addingStep ? 'Adding...' : 'Add step'}</button>
            </form>
            {error && <p style={{ color: 'var(--text-red-700)', marginBottom: '1rem' }}>{error}</p>}
            {workflowStepsLoading ? (
              <p>Loading steps...</p>
            ) : workflowSteps.length === 0 ? (
              <p style={{ color: 'var(--text-muted)' }}>No steps yet. Add steps above.</p>
            ) : (
              <ol style={{ margin: 0, paddingLeft: '1.25rem' }}>
                {workflowSteps.map((s) => (
                  <li key={s.id} style={{ marginBottom: '0.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                    {editingStepId === s.id ? (
                      <>
                        <input
                          type="text"
                          value={editingStepName}
                          onChange={(e) => setEditingStepName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') saveEditStep(s.id)
                            if (e.key === 'Escape') cancelEditStep()
                          }}
                          disabled={updatingStepId === s.id}
                          style={{ flex: 1, padding: '0.35rem', fontSize: '0.875rem' }}
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={() => saveEditStep(s.id)}
                          disabled={updatingStepId === s.id || !editingStepName.trim()}
                          style={{ padding: '2px 6px', fontSize: '0.75rem' }}
                        >
                          {updatingStepId === s.id ? '...' : 'Save'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            // Copy the step with current edited name
                            const stepToCopy = { ...s, name: editingStepName.trim() || s.name }
                            copyTemplateStep(stepToCopy)
                            cancelEditStep()
                          }}
                          disabled={updatingStepId === s.id}
                          style={{ padding: '2px 6px', fontSize: '0.75rem', background: '#2563eb', color: 'white', border: 'none', borderRadius: 2 }}
                        >
                          Copy
                        </button>
                        <button
                          type="button"
                          onClick={cancelEditStep}
                          disabled={updatingStepId === s.id}
                          style={{ padding: '2px 6px', fontSize: '0.75rem' }}
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <span>{s.name}</span>
                        <div style={{ display: 'flex', gap: '0.35rem' }}>
                          <button
                            type="button"
                            onClick={() => startEditStep(s)}
                            style={{ padding: '2px 6px', fontSize: '0.75rem' }}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => copyTemplateStep(s)}
                            style={{ padding: '2px 6px', fontSize: '0.75rem', background: '#2563eb', color: 'white', border: 'none', borderRadius: 2 }}
                          >
                            Copy
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteWorkflowStep(s.id)}
                            disabled={deletingStepId === s.id}
                            style={{ padding: '2px 6px', fontSize: '0.75rem', color: 'var(--text-red-700)' }}
                          >
                            {deletingStepId === s.id ? '...' : 'Remove'}
                          </button>
                        </div>
                      </>
                    )}
                  </li>
                ))}
              </ol>
            )}
            <div style={{ marginTop: '1rem' }}>
              <button type="button" onClick={closeWorkflow}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

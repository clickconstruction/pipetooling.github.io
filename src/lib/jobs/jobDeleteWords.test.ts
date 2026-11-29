import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import { JOB_DELETE_EDIT_PRESS_NAME, jobDeleteNumberLabel, jobDeletePressWords, jobDeletedWords } from './jobDeleteWords'

// Made-up numbers. An older job carries an HCP number; a job made in the app carries the app's own.
const HCP = { hcp_number: '9001', click_number: null }
const OWN = { hcp_number: null, click_number: '1113' }
const BOTH = { hcp_number: '9001', click_number: '1113' }
const NONE = { hcp_number: ' ', click_number: null }

describe('a job’s delete, in words (findings 543 to 545)', () => {
  it('the confirm labels the number by what it is', () => {
    expect(jobDeleteNumberLabel(HCP)).toBe('HCP')
    // The walk's own case: the number is the app's own, and the confirm called it HCP.
    expect(jobDeleteNumberLabel(OWN)).toBe('Job number')
    // The HCP number is the one shown when a job has both.
    expect(jobDeleteNumberLabel(BOTH)).toBe('HCP')
    expect(jobDeleteNumberLabel(NONE)).toBe('Job number')
  })

  it('the confirm’s press names what it deletes', () => {
    expect(jobDeletePressWords(OWN)).toBe('Delete job 1113')
    expect(jobDeletePressWords(BOTH)).toBe('Delete job 9001')
    expect(jobDeletePressWords(NONE)).toBe('Delete job')
  })

  it('the Edit tab’s press has a name that says job, and begins with the word on the press', () => {
    expect(JOB_DELETE_EDIT_PRESS_NAME).toBe('Delete job…')
    expect(JOB_DELETE_EDIT_PRESS_NAME.startsWith('Delete')).toBe(true)
  })

  it('the delete says it is done, and where the copy is', () => {
    expect(jobDeletedWords(OWN)).toBe('Job 1113 deleted. A dev can put it back for 90 days from Recently deleted.')
    expect(jobDeletedWords(NONE)).toBe('Job deleted. A dev can put it back for 90 days from Recently deleted.')
    expect(plainWordsFailures(jobDeletedWords(OWN))).toEqual([])
  })
})

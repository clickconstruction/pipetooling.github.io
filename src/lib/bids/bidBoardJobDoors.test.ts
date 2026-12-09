import { describe, expect, it } from 'vitest'
import { indexJobDoors, jobCameraSlot, jobDoorName, jobFolderSlot, landedJobPhotos } from './bidBoardJobDoors'

describe('the job a bid became, for the board', () => {
  it('indexes the read by bid, and leaves out a row with no bid or no job', () => {
    const doors = indexJobDoors([
      { bid_id: 'b1', job_id: 'j1', hcp_number: '9102', drive_link: ' https://drive.google.com/drive/folders/AlderLane ', photo_count: 3 },
      { bid_id: 'b2', job_id: 'j2', hcp_number: '', drive_link: null, photo_count: null },
      { bid_id: null, job_id: 'j3', hcp_number: '1', drive_link: null, photo_count: 1 },
      { bid_id: 'b4', job_id: null, hcp_number: '1', drive_link: null, photo_count: 1 },
    ])
    expect([...doors.keys()]).toEqual(['b1', 'b2'])
    expect(doors.get('b1')).toEqual({ jobId: 'j1', hcpNumber: '9102', driveLink: 'https://drive.google.com/drive/folders/AlderLane', photoCount: 3 })
    expect(doors.get('b2')).toEqual({ jobId: 'j2', hcpNumber: '', driveLink: null, photoCount: 0 })
  })

  it('names the job by its number, however the number is stored', () => {
    expect(jobDoorName('9102')).toBe('job J9102')
    expect(jobDoorName('J9102')).toBe('job J9102')
    expect(jobDoorName('  ')).toBe('the job')
  })
})

describe('a job numbered by Click (findings 501 and 502)', () => {
  it('is named by its Click number when it has no HCP number, in both titles', () => {
    const door = indexJobDoors([{ bid_id: 'b1', job_id: 'j-new', hcp_number: '', click_number: '1139', drive_link: 'https://drive.google.com/drive/folders/ZzTest', photo_count: 0 }]).get('b1')!
    expect(door.hcpNumber).toBe('1139')
    // Where both titles read *the job*.
    expect(jobCameraSlot(door).title).toBe('Job photos: none yet on job J1139')
    expect(jobFolderSlot(door).title).toBe('Job folder: job J1139')
    expect(jobFolderSlot({ ...door, driveLink: null }).title).toBe('Job folder: job J1139 has no Drive folder yet')
  })

  it('the HCP number wins where a job has both, and a blank HCP number is no number', () => {
    const doors = indexJobDoors([
      { bid_id: 'b1', job_id: 'j1', hcp_number: '9102', click_number: '1113', drive_link: null, photo_count: 2 },
      { bid_id: 'b2', job_id: 'j2', hcp_number: '  ', click_number: ' 1139 ', drive_link: null, photo_count: 0 },
      { bid_id: 'b3', job_id: 'j3', hcp_number: null, click_number: null, drive_link: null, photo_count: 0 },
    ])
    expect(doors.get('b1')!.hcpNumber).toBe('9102')
    expect(doors.get('b2')!.hcpNumber).toBe('1139')
    // Neither number: the title still falls back to *the job*.
    expect(doors.get('b3')!.hcpNumber).toBe('')
    expect(jobCameraSlot(doors.get('b3')!).title).toBe('Job photos: none yet on the job')
  })

  it('a read from before the function answered the column names the job as it did', () => {
    const doors = indexJobDoors([
      { bid_id: 'b1', job_id: 'j1', hcp_number: '9102', drive_link: null, photo_count: 1 },
      { bid_id: 'b2', job_id: 'j2', hcp_number: '', drive_link: null, photo_count: 0 },
    ])
    expect(jobCameraSlot(doors.get('b1')!).title).toBe('Job photos: 1 photo on job J9102')
    expect(jobFolderSlot(doors.get('b2')!).title).toBe('Job folder: the job has no Drive folder yet')
  })

  it('a bid with two jobs draws the newer one’s pair, and the titles say which job that is', () => {
    // The function answers one row a bid, the newer job’s. The pair names it, so the row says whose doors they are.
    const door = indexJobDoors([{ bid_id: 'b1', job_id: 'j-new', hcp_number: '', click_number: '1139', drive_link: null, photo_count: 4 }]).get('b1')!
    expect(jobCameraSlot(door).title).toBe('Job photos: 4 photos on job J1139')
  })
})

describe('the J camera', () => {
  const door = { jobId: 'j1', hcpNumber: '9102', driveLink: null, photoCount: 0 }

  it('is grey with no count when the job has no photos', () => {
    expect(jobCameraSlot(door)).toEqual({ state: 'grey', count: null, title: 'Job photos: none yet on job J9102' })
  })

  it('is blue with its count when it has some', () => {
    expect(jobCameraSlot({ ...door, photoCount: 1 })).toEqual({ state: 'blue', count: '1', title: 'Job photos: 1 photo on job J9102' })
    expect(jobCameraSlot({ ...door, photoCount: 12 })).toEqual({ state: 'blue', count: '12', title: 'Job photos: 12 photos on job J9102' })
  })
})

describe('the J folder', () => {
  it('goes out to the job’s Drive folder', () => {
    expect(jobFolderSlot({ jobId: 'j1', hcpNumber: '9102', driveLink: 'https://drive.google.com/drive/folders/AlderLane', photoCount: 0 })).toEqual({ href: 'https://drive.google.com/drive/folders/AlderLane', title: 'Job folder: job J9102' })
  })

  it('says so when the job has no folder yet', () => {
    expect(jobFolderSlot({ jobId: 'j1', hcpNumber: '', driveLink: null, photoCount: 0 })).toEqual({ href: null, title: 'Job folder: the job has no Drive folder yet' })
  })
})

// Finding 1071: the J camera read *none yet* after photos were added in the window it opens.
describe('a landed press that moves the J camera’s count', () => {
  it('is a job’s photos, whichever job', () => {
    expect(landedJobPhotos({ kind: 'job-photos' })).toBe(true)
  })

  it('is no other press, and no empty event', () => {
    expect(landedJobPhotos({ kind: 'bid-photos' })).toBe(false)
    expect(landedJobPhotos({ kind: 'job-note' })).toBe(false)
    expect(landedJobPhotos({})).toBe(false)
    expect(landedJobPhotos(null)).toBe(false)
    expect(landedJobPhotos(undefined)).toBe(false)
  })
})

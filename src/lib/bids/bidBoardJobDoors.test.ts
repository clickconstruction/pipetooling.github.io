import { describe, expect, it } from 'vitest'
import { indexJobDoors, jobCameraSlot, jobDoorName, jobFolderSlot } from './bidBoardJobDoors'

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

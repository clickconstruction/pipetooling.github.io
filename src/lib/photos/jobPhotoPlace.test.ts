import { describe, expect, it } from 'vitest'
import { jobPhotoLinks, jobPhotoPlace, type DriveNode, type JobPhotoLinks, type ReadDriveNode } from '../../../supabase/functions/_shared/jobPhotoPlace'
import { photoShareOwnBucketPath } from '../../../supabase/functions/_shared/photoShare'

const FOLDER = 'application/vnd.google-apps.folder'
const JOB_NAME = '4101 · Oak Hollow Bldg C'

/**
 * A made-up tree: Jobs › a customer › the job's folder with its five, a second folder of the job's name beside it,
 * another job's folder, and a folder of the same name under another customer.
 */
const TREE: DriveNode[] = [
  { id: 'root', name: 'Jobs', mimeType: FOLDER, parentId: null },
  { id: 'customer', name: 'Oak Hollow LLC', mimeType: FOLDER, parentId: 'root' },
  { id: 'job', name: JOB_NAME, mimeType: FOLDER, parentId: 'customer' },
  { id: 'job-pictures', name: 'Customer Pictures', mimeType: FOLDER, parentId: 'job' },
  { id: 'job-plans', name: 'Plans', mimeType: FOLDER, parentId: 'job' },
  { id: 'job-team', name: 'Team only', mimeType: FOLDER, parentId: 'job' },
  { id: 'job-photos', name: 'Photos', mimeType: FOLDER, parentId: 'job-team' },
  { id: 'job-sent', name: 'Sent by us', mimeType: FOLDER, parentId: 'job-team' },
  { id: 'twin', name: JOB_NAME, mimeType: FOLDER, parentId: 'customer' },
  { id: 'twin-pictures', name: 'Customer Pictures', mimeType: FOLDER, parentId: 'twin' },
  { id: 'twin-team', name: 'Team only', mimeType: FOLDER, parentId: 'twin' },
  { id: 'twin-photos', name: 'Photos', mimeType: FOLDER, parentId: 'twin-team' },
  { id: 'other-job', name: '4102 · Elm Court', mimeType: FOLDER, parentId: 'customer' },
  { id: 'other-pictures', name: 'Customer Pictures', mimeType: FOLDER, parentId: 'other-job' },
  { id: 'other-customer', name: 'Pine Ridge Homes', mimeType: FOLDER, parentId: 'root' },
  { id: 'same-name-elsewhere', name: JOB_NAME, mimeType: FOLDER, parentId: 'other-customer' },
  { id: 'elsewhere-pictures', name: 'Customer Pictures', mimeType: FOLDER, parentId: 'same-name-elsewhere' },
  { id: 'office-kept', name: 'Site photos from the office', mimeType: FOLDER, parentId: 'customer' },
  // The files.
  { id: 'in-pictures', name: 'a.jpg', mimeType: 'image/jpeg', parentId: 'job-pictures' },
  { id: 'in-photos', name: 'b.png', mimeType: 'image/png', parentId: 'job-photos' },
  { id: 'in-twin-pictures', name: 'c.jpg', mimeType: 'image/jpeg', parentId: 'twin-pictures' },
  { id: 'in-twin-photos', name: 'd.jpg', mimeType: 'image/jpeg', parentId: 'twin-photos' },
  { id: 'in-other-job', name: 'e.jpg', mimeType: 'image/jpeg', parentId: 'other-pictures' },
  { id: 'in-same-name-elsewhere', name: 'f.jpg', mimeType: 'image/jpeg', parentId: 'elsewhere-pictures' },
  { id: 'in-job-folder', name: 'g.jpg', mimeType: 'image/jpeg', parentId: 'job' },
  { id: 'in-plans', name: 'h.jpg', mimeType: 'image/jpeg', parentId: 'job-plans' },
  { id: 'in-sent', name: 'i.jpg', mimeType: 'image/jpeg', parentId: 'job-sent' },
  { id: 'paper-in-pictures', name: 'contract.pdf', mimeType: 'application/pdf', parentId: 'job-pictures' },
  { id: 'in-office-kept', name: 'j.jpg', mimeType: 'image/jpeg', parentId: 'office-kept' },
  { id: 'at-the-top', name: 'k.jpg', mimeType: 'image/jpeg', parentId: null },
]

function reader(): { read: ReadDriveNode; asked: string[] } {
  const asked: string[] = []
  return {
    asked,
    read: async (id) => {
      asked.push(id)
      return TREE.find((n) => n.id === id) ?? null
    },
  }
}

const BOTH: JobPhotoLinks = { picturesId: 'job-pictures', jobFolderId: 'job' }
const where = async (links: JobPhotoLinks, fileId: string) => (await jobPhotoPlace(reader().read, links, fileId))?.place ?? null

describe('whether a Drive file is one of a job’s own pictures', () => {
  it('a picture in the job’s pictures folder or its Team only › Photos is the job’s', async () => {
    expect(await jobPhotoPlace(reader().read, BOTH, 'in-pictures')).toEqual({ place: 'pictures', mime: 'image/jpeg' })
    expect(await jobPhotoPlace(reader().read, BOTH, 'in-photos')).toEqual({ place: 'photos', mime: 'image/png' })
  })

  it('a picture in the pictures folder is settled by one read', async () => {
    const r = reader()
    await jobPhotoPlace(r.read, BOTH, 'in-pictures')
    expect(r.asked).toEqual(['in-pictures'])
  })

  it('a picture in another job’s folder is not, and neither is one under the same name at another customer', async () => {
    expect(await where(BOTH, 'in-other-job')).toBeNull()
    expect(await where(BOTH, 'in-same-name-elsewhere')).toBeNull()
  })

  it('only the two photo folders count: not the job’s folder itself, its Plans or its Sent by us', async () => {
    expect(await where(BOTH, 'in-job-folder')).toBeNull()
    expect(await where(BOTH, 'in-plans')).toBeNull()
    expect(await where(BOTH, 'in-sent')).toBeNull()
  })

  it('a file that is not a picture is not, wherever it sits', async () => {
    expect(await where(BOTH, 'paper-in-pictures')).toBeNull()
  })

  it('a file Drive does not show, or one with no folder above it, is not', async () => {
    expect(await where(BOTH, 'gone')).toBeNull()
    expect(await where(BOTH, 'at-the-top')).toBeNull()
  })

  it('a job with no folder linked has no pictures of its own in Drive', async () => {
    const r = reader()
    expect(await jobPhotoPlace(r.read, { picturesId: null, jobFolderId: null }, 'in-pictures')).toBeNull()
    expect(r.asked).toEqual([])
  })

  it('a second folder of the job’s own name beside its folder holds the job’s pictures too', async () => {
    expect(await where(BOTH, 'in-twin-pictures')).toBe('twin')
    expect(await where(BOTH, 'in-twin-photos')).toBe('twin')
    // The job keeps the other of the two: then the first is the one beside it.
    expect(await where({ picturesId: 'twin-pictures', jobFolderId: 'twin' }, 'in-pictures')).toBe('twin')
    expect(await where({ picturesId: 'twin-pictures', jobFolderId: 'twin' }, 'in-twin-pictures')).toBe('pictures')
  })

  it('a job that links its pictures folder alone still owns the folder it sits in', async () => {
    const picturesOnly: JobPhotoLinks = { picturesId: 'job-pictures', jobFolderId: null }
    expect(await where(picturesOnly, 'in-pictures')).toBe('pictures')
    expect(await where(picturesOnly, 'in-photos')).toBe('photos')
    expect(await where(picturesOnly, 'in-twin-pictures')).toBe('twin')
    expect(await where(picturesOnly, 'in-other-job')).toBeNull()
  })

  it('a pictures folder the office keeps elsewhere counts by its link, and names no folder above it as the job’s', async () => {
    const kept: JobPhotoLinks = { picturesId: 'office-kept', jobFolderId: 'job' }
    expect(await where(kept, 'in-office-kept')).toBe('pictures')
    expect(await where(kept, 'in-pictures')).toBe('pictures')
    expect(await where(kept, 'in-other-job')).toBeNull()
    expect(await where({ picturesId: 'office-kept', jobFolderId: null }, 'in-other-job')).toBeNull()
  })

  it('the row’s links are read as Drive folders, and anything else is no folder', () => {
    expect(jobPhotoLinks({ job_pictures_link: 'https://drive.google.com/drive/folders/pictures-folder-000000001', google_drive_link: 'https://drive.google.com/drive/u/0/folders/job-folder-00000000000001?usp=sharing' })).toEqual({
      picturesId: 'pictures-folder-000000001',
      jobFolderId: 'job-folder-00000000000001',
    })
    expect(jobPhotoLinks({ job_pictures_link: 'https://photos.example.com/album/1', google_drive_link: '' })).toEqual({ picturesId: null, jobFolderId: null })
    expect(jobPhotoLinks(null)).toEqual({ picturesId: null, jobFolderId: null })
  })
})

describe('a photo’s bucket copy is the object named by its own id', () => {
  const job = '3f2b6c1e-0d4a-4c8e-9b7a-1a2b3c4d5e6f'
  const id = '7a1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d'
  const other = '0b9a8c7d-6e5f-4a3b-9c2d-1e0f9a8b7c6d'

  it('the phone’s own path reads, under whichever job the row sits on now', () => {
    expect(photoShareOwnBucketPath({ id, storage_path: `${job}/${id}.jpg` })).toBe(`${job}/${id}.jpg`)
    expect(photoShareOwnBucketPath({ id, storage_path: `${other}/${id}.jpg` })).toBe(`${other}/${id}.jpg`)
    expect(photoShareOwnBucketPath({ id: id.toUpperCase(), storage_path: `${job}/${id}.webp` })).toBe(`${job}/${id}.webp`)
  })

  it('another photo’s object, a path with more in it, or none does not', () => {
    expect(photoShareOwnBucketPath({ id, storage_path: `${job}/${other}.jpg` })).toBeNull()
    expect(photoShareOwnBucketPath({ id, storage_path: `${job}/${id}.jpg/x` })).toBeNull()
    expect(photoShareOwnBucketPath({ id, storage_path: `../${job}/${id}.jpg` })).toBeNull()
    expect(photoShareOwnBucketPath({ id, storage_path: `${id}.jpg` })).toBeNull()
    expect(photoShareOwnBucketPath({ id, storage_path: '' })).toBeNull()
    expect(photoShareOwnBucketPath({ id, storage_path: null })).toBeNull()
  })
})

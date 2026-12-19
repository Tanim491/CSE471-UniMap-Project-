import { useEffect, useState } from 'react'
import api from '../api/client'

// Loads everything the Discover list, both maps and Compare need, once,
// and joins it into one row per program:
//   GET /api/student/programs          programs (+ university, country, tuition)
//   GET /api/student/universities      ranking, website, latitude/longitude
//   GET /api/housing/universities      city + country name per university
//   GET /api/student/countries         country ids for the filters
//   GET /api/student/scholarships      scholarships (counted per program)
//   GET /api/cost/programs/net-costs   real net cost per program (Kamran)

// Badge colours from the Figma (TU blue, RW teal, UT navy, UW amber, ...)
const BADGE_COLORS = ['#2f6fde', '#0f766e', '#1e3a8a', '#a16207', '#b91c1c', '#0369a1', '#be185d', '#7c3aed', '#047857', '#c2410c']

const SMALL_WORDS = new Set(['of', 'the', 'and', 'de', 'du', 'für', 'la'])

export function uniInitials(name = '') {
  const words = name.split(/[\s-]+/).filter((w) => w && !SMALL_WORDS.has(w.toLowerCase()))
  if (!words.length) return '?'
  // RWTH Aachen -> RW, UCL -> UC
  if (words[0].length >= 3 && words[0] === words[0].toUpperCase()) return words[0].slice(0, 2)
  return ((words[0][0] || '') + (words[1]?.[0] || '')).toUpperCase()
}

export function uniColor(id) {
  return BADGE_COLORS[(Number(id) || 0) % BADGE_COLORS.length]
}

// "Technical University of Munich" -> "TU Munich", for the compare tray
export function shortUniName(name = '', city = '') {
  if (name.length <= 16) return name
  return city ? `${uniInitials(name)} ${city}` : name.slice(0, 16) + '…'
}

function parseRequirement(text, label) {
  const match = new RegExp(`${label}\\s*(?:>=|≥|min(?:imum)?)?\\s*([0-9]+(?:\\.[0-9]+)?)`, 'i').exec(text || '')
  return match ? Number(match[1]) : null
}

function degreeMatches(scholarshipLevel, programLevel) {
  const s = (scholarshipLevel || '').toLowerCase()
  const p = (programLevel || '').toLowerCase()
  if (!s || s === 'all' || s === 'any') return true
  return s.startsWith(p.slice(0, 4)) || p.startsWith(s.slice(0, 4))
}

let cached = null // shared promise, so every page reuses one download

async function loadCatalog() {
  const safe = (p) => p.then((r) => r.data).catch(() => [])
  const [programs, universities, places, countries, scholarships, netCosts] = await Promise.all([
    api.get('/api/student/programs').then((r) => r.data),
    safe(api.get('/api/student/universities')),
    safe(api.get('/api/housing/universities')),
    safe(api.get('/api/student/countries')),
    safe(api.get('/api/student/scholarships')),
    safe(api.get('/api/cost/programs/net-costs')),
  ])

  const uniById = Object.fromEntries(universities.map((u) => [u.id, u]))
  const placeById = Object.fromEntries(places.map((p) => [p.id, p]))
  const countryById = Object.fromEntries(countries.map((c) => [c.id, c]))
  const netById = Object.fromEntries(netCosts.map((n) => [n.program_id, n]))

  const rows = programs.map((p) => {
    const u = uniById[p.university_id] || {}
    const place = placeById[p.university_id] || {}
    const country = countryById[u.country_id] || {}
    const net = netById[p.id] || {}
    const countryName = p.country_name || place.country || country.name || ''
    const programScholarships = scholarships.filter(
      (s) => s.country === countryName && degreeMatches(s.degree_level, p.degree_level),
    )
    return {
      id: p.id,
      name: p.name,
      degree: p.degree_level,
      field: p.field,
      language: p.language,
      deadline: p.deadline,
      requirements: p.requirements,
      tuition: p.tuition_fee,
      applicationFee: p.application_fee,
      currency: p.currency || net.local_currency || 'EUR',
      tuitionBdt: p.tuition_fee_bdt,
      minGpa: parseRequirement(p.requirements, 'GPA'),
      ielts: parseRequirement(p.requirements, 'IELTS'),
      years: net.years ?? null,
      netEur: net.real_net_cost_eur ?? null,
      netLocal: net.real_net_cost_local ?? null,
      netBdt: net.real_net_cost_bdt ?? null,
      scholarships: programScholarships,
      university: {
        id: p.university_id,
        name: p.university_name || u.name,
        initials: uniInitials(p.university_name || u.name),
        color: uniColor(p.university_id),
        ranking: u.ranking ?? null,
        website: u.website,
        lat: u.latitude ?? place.latitude ?? null,
        lng: u.longitude ?? place.longitude ?? null,
        city: place.city || '',
        country: countryName,
        countryId: u.country_id ?? country.id ?? null,
        iso: country.iso_code || '',
      },
    }
  })

  // Tuition in EUR for the tuition slider: tuition in BDT ÷ (EUR→BDT rate).
  const withRate = netCosts.find((n) => n.real_net_cost_eur > 0 && n.real_net_cost_bdt > 0)
  const eurToBdt = withRate ? withRate.real_net_cost_bdt / withRate.real_net_cost_eur : null
  rows.forEach((r) => {
    r.tuitionEur = r.currency === 'EUR' ? r.tuition : eurToBdt && r.tuitionBdt != null ? Math.round(r.tuitionBdt / eurToBdt) : r.tuition
  })

  return { programs: rows, countries, eurToBdt }
}

export function useProgramCatalog() {
  const [state, setState] = useState({ loading: true, error: '', programs: [], countries: [] })

  useEffect(() => {
    if (!cached) cached = loadCatalog()
    let alive = true
    cached
      .then((data) => alive && setState({ loading: false, error: '', ...data }))
      .catch((err) => {
        cached = null // allow a retry next time
        if (alive) setState({ loading: false, error: err?.response?.data?.detail || 'Could not load programs.', programs: [], countries: [] })
      })
    return () => {
      alive = false
    }
  }, [])

  return state
}

// Forget the cached download (e.g. after logout or an admin edit).
export function resetProgramCatalog() {
  cached = null
}

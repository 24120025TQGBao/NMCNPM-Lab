import { useContext } from 'react'
import { AllergyFilterContext } from './allergyFilterContext'

export function useAllergyFilter() {
  return useContext(AllergyFilterContext)
}

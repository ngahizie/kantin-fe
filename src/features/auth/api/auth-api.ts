import apiClient from '@/lib/api-client'
import type { UserRole } from '@/stores/use-role-store'

export interface LoginPayload {
  email: string
  username: string
  password: string
  sekolah_id?: number
}

interface LoginResponseData {
  token: string
  user: {
    id: number | string
    nama: string
    email: string
    currentRole?: UserRole
    roles: string[]
    sekolah?: {
      id: number
      nama: string
    }
  }
}

export const authApi = {
  async login(payload: LoginPayload): Promise<LoginResponseData | undefined> {
    const response = await apiClient.post<{
      code: number
      status: string
      message: string
      data: LoginResponseData
    }>('/api/v1/auth/login', payload)
    return response.data?.data
  },
}

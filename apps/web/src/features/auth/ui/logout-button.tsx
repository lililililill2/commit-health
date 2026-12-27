'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { useRouter } from 'next/navigation';

import { getSession, sessionQueryKey } from '@/entities/session';
import { apiClient } from '@/shared/api';

export function LogoutButton() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const logout = useMutation({
    mutationFn: async () => {
      const current = await getSession();
      if (!current) return;
      try {
        await apiClient.post('auth/logout', {}, { headers: { 'X-CSRF-Token': current.csrfToken } });
      } catch (error) {
        if (!isAxiosError(error) || error.response?.status !== 401) throw error;
      }
    },
    onSuccess: async () => {
      await queryClient.cancelQueries();
      queryClient.clear();
      queryClient.setQueryData(sessionQueryKey, null);
      router.replace('/');
      router.refresh();
    },
  });

  return (
    <div className="space-y-3">
      <button
        type="button"
        disabled={logout.isPending}
        onClick={() => logout.mutate()}
        className="h-12 w-full cursor-pointer rounded-[14px] bg-[#f2f7f8] text-sm font-bold text-[#55656f] transition-colors hover:bg-[#e6eff2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#397ea9] disabled:cursor-wait disabled:opacity-50"
      >
        {logout.isPending ? '로그아웃 중…' : '로그아웃'}
      </button>
      {logout.isError && (
        <p role="alert" className="text-sm text-[#9a3324]">
          로그아웃에 실패했습니다. 다시 시도해 주세요.
        </p>
      )}
    </div>
  );
}

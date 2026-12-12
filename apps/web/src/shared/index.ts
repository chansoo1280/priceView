// shared 계층 Public API
// 순수 재사용 코드 (비즈니스 로직 없음)
// 의존 가능: (없음)

export * from './ui';
export * from './lib';
export * from './api';

// 사용 패턴:
// import { Button, Card, Spinner } from '@/shared/ui';
// import { formatPrice, formatDate, cn } from '@/shared/lib';
// import { fetcher, handleError } from '@/shared/api';
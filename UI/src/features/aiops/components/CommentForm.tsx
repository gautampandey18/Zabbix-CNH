import { useState, type FormEvent } from 'react';
import { Button, CircularProgress, Stack } from '@mui/material';
import { LIMITS, validateComment } from '@zabbix-cnh/contracts';
import { useAppDispatch } from '@/store/hooks';
import { toastShown } from '@/store/uiSlice';
import { errorMessage } from '@/services/api/baseQuery';
import { CountedTextField } from '@/design-system/FormFields';
import { useAddCommentMutation } from '@/features/aiops/api/aiopsApi';

export function CommentForm({ incidentId }: { incidentId: string }) {
  const dispatch = useAppDispatch();
  const [text, setText] = useState('');
  const [touched, setTouched] = useState(false);
  const [add, { isLoading }] = useAddCommentMutation();
  const errors = validateComment({ text });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (errors.text) return;
    try {
      await add({ id: incidentId, text: text.trim() }).unwrap();
      setText('');
      setTouched(false);
      dispatch(toastShown('success', 'Comment posted'));
    } catch (err) {
      dispatch(toastShown('error', `Comment not posted – your text is kept. ${errorMessage(err)}`));
    }
  };

  return (
    <Stack component="form" spacing={1} onSubmit={submit} noValidate>
      <CountedTextField
        multiline
        minRows={2}
        label="Add a comment"
        value={text}
        onChange={setText}
        onBlur={() => text && setTouched(true)}
        max={LIMITS.comment.max}
        touched={touched}
        error={errors.text}
        hint="Visible to everyone in this tenant"
        disabled={isLoading}
      />
      <Button
        type="submit"
        variant="contained"
        sx={{ alignSelf: 'flex-end' }}
        disabled={isLoading || !!errors.text}
        startIcon={isLoading ? <CircularProgress size={16} color="inherit" /> : undefined}
      >
        {isLoading ? 'Posting…' : 'Post comment'}
      </Button>
    </Stack>
  );
}

import { Upload } from "tus-js-client";
import { z } from "zod";

import { supabase } from "@/integrations/supabase/client";
import { STATEMENT_BUCKET, STATEMENT_UPLOAD_CHUNK } from "@/lib/statement-file-policy";

export async function uploadStatementOriginal(
  file: File,
  userId: string,
  onProgress: (progress: number) => void,
  signal: AbortSignal,
): Promise<string> {
  const path = `${userId}/${crypto.randomUUID()}`;
  const backendUrl = z.url().parse(import.meta.env["VITE_SUPABASE_URL"]);
  const publishableKey = z
    .string()
    .min(1)
    .parse(import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"]);
  const endpoint = `${backendUrl}/storage/v1/upload/resumable`;
  await new Promise<void>((resolve, reject) => {
    const upload = new Upload(file, {
      endpoint,
      chunkSize: STATEMENT_UPLOAD_CHUNK,
      retryDelays: [0, 1000, 3000, 5000, 10_000],
      uploadDataDuringCreation: true,
      storeFingerprintForResuming: false,
      headers: { apikey: publishableKey },
      metadata: {
        bucketName: STATEMENT_BUCKET,
        objectName: path,
        contentType: file.type === "" ? "application/octet-stream" : file.type,
        cacheControl: "3600",
      },
      onBeforeRequest: async (request) => {
        const { data, error } = await supabase.auth.getSession();
        if (error !== null || data.session === null) {
          throw new Error("Entre novamente para enviar o arquivo.");
        }
        request.setHeader("Authorization", `Bearer ${data.session.access_token}`);
      },
      onProgress: (sent, total) => {
        onProgress(Math.floor((sent / total) * 100));
      },
      onError: (error) => {
        signal.removeEventListener("abort", cancel);
        reject(error);
      },
      onSuccess: () => {
        signal.removeEventListener("abort", cancel);
        resolve();
      },
    });
    const cancel = (): void => {
      void upload.abort(true).catch(() => null);
      reject(new Error("Envio cancelado."));
    };
    if (signal.aborted) {
      cancel();
      return;
    }
    signal.addEventListener("abort", cancel, { once: true });
    upload.start();
  });
  return path;
}

export async function removeStatementOriginal(path: string): Promise<void> {
  const { error } = await supabase.storage.from(STATEMENT_BUCKET).remove([path]);
  if (error !== null) {
    throw new Error(error.message);
  }
}

export async function statementOriginalUrl(path: string): Promise<string> {
  const { data, error } = await supabase.storage.from(STATEMENT_BUCKET).createSignedUrl(path, 3600);
  if (error !== null) {
    throw new Error(error.message);
  }
  return data.signedUrl;
}

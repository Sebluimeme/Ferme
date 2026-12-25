/** Identifie le déploiement chargé, y compris les publications faites par la CLI sans commit Git. */
export function getDeploymentVersion(env: NodeJS.ProcessEnv = process.env): string {
  return env.NEXT_PUBLIC_APP_VERSION || env.VERCEL_DEPLOYMENT_ID || env.VERCEL_URL
    || env.VERCEL_GIT_COMMIT_SHA || "local";
}

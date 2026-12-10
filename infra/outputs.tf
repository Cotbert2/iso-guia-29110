output "aws_role_arn" {
  description = "GitHub Actions role. Null unless create_github_oidc is true."
  value       = one(aws_iam_role.github[*].arn)
}

output "aws_region" {
  value = local.region
}

output "ecr_repository_url" {
  value = aws_ecr_repository.backend.repository_url
}

output "ec2_instance_id" {
  value = aws_instance.api.id
}

output "ssm_deploy_document" {
  value = aws_ssm_document.deploy.name
}

output "amplify_app_id" {
  value = aws_amplify_app.frontend.id
}

output "amplify_branch" {
  value = aws_amplify_branch.frontend.branch_name
}

output "frontend_origin" {
  value = local.frontend_origin
}

output "api_origin" {
  description = "HTTPS origin of the API (CloudFront). Used as the Angular API base and by the smoke tests."
  value       = "https://${aws_cloudfront_distribution.api.domain_name}"
}

output "api_origin_dns" {
  description = "Public DNS name of the Elastic IP used as the CloudFront origin."
  value       = aws_eip.api.public_dns
}

output "cloudfront_distribution_id" {
  value = aws_cloudfront_distribution.api.id
}

output "ses_sender_email" {
  value = var.ses_sender_email
}

output "docker_platform" {
  description = "Platform the backend image must be built for."
  value       = local.docker_platform
}

output "runtime_parameter" {
  value = local.runtime_parameter
}

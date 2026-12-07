output "aws_role_arn" {
  value = aws_iam_role.github.arn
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
  value = "https://${var.api_domain}"
}

output "runtime_parameter" {
  value = local.runtime_parameter
}

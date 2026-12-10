variable "aws_region" {
  type    = string
  default = "us-east-1"
}

variable "project_name" {
  type    = string
  default = "iso-guia-29110"

  validation {
    condition     = can(regex("^[a-z][a-z0-9-]{2,29}$", var.project_name))
    error_message = "El nombre debe tener entre 3 y 30 caracteres ASCII en minúsculas."
  }
}

variable "ses_sender_email" {
  description = "Single email address used as SES sender. SES emails a verification link to it. In the SES sandbox, every recipient must be verified as well."
  type        = string

  validation {
    condition     = can(regex("^[A-Za-z0-9._+-]+@([a-z0-9-]+\\.)+[a-z]{2,}$", var.ses_sender_email))
    error_message = "Provide a plain email address, for example sender@example.com."
  }
}

variable "use_ses" {
  description = "Create the SES email identity. Set to false when SMTP_URL points to an external provider such as Gmail; ses_sender_email is then only the From address and must match the SMTP account."
  type        = bool
  default     = true
}

variable "allowed_account_id" {
  description = "Terraform refuses to run against any other AWS account (guard against a wrong profile)."
  type        = string
  default     = "842177958701"
}

variable "github_repository" {
  type    = string
  default = "Cotbert2/iso-guia-29110"

  validation {
    condition     = can(regex("^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$", var.github_repository))
    error_message = "Usa el formato propietario/repositorio."
  }
}

variable "create_github_oidc" {
  description = "Create the GitHub Actions OIDC role (CI/CD path). Leave false for local deployments with deploy-local.sh."
  type        = bool
  default     = false
}

variable "github_oidc_provider_arn" {
  description = "ARN of an existing GitHub OIDC provider in the account. Empty to create one (only used when create_github_oidc is true)."
  type        = string
  default     = ""
}

variable "architecture" {
  description = "CPU architecture of the EC2 instance and the backend image: arm64 (Graviton, t4g) or x86_64 (t3)."
  type        = string
  default     = "arm64"

  validation {
    condition     = contains(["arm64", "x86_64"], var.architecture)
    error_message = "architecture must be arm64 or x86_64."
  }
}

variable "instance_type" {
  description = "EC2 instance type. Null selects t4g.small (arm64) or t3.small (x86_64)."
  type        = string
  default     = null
}

variable "ami_id" {
  description = "Ubuntu 24.04 AMI matching var.architecture. Empty to query Canonical's public SSM parameter."
  type        = string
  default     = ""
}

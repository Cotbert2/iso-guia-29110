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

variable "route53_zone_id" {
  description = "ID de la zona pública existente en Route 53."
  type        = string
}

variable "api_domain" {
  description = "Dominio del proxy HTTPS. Debe pertenecer a la zona pública indicada."
  type        = string

  validation {
    condition     = can(regex("^([a-z0-9]([a-z0-9-]*[a-z0-9])?\\.)+[a-z]{2,}$", var.api_domain))
    error_message = "Indica un nombre DNS en minúsculas, sin esquema ni barra final."
  }
}

variable "smtp_from" {
  description = "Dirección del dominio de Route 53 utilizada como remitente en SES."
  type        = string

  validation {
    condition     = can(regex("^[A-Za-z0-9._+-]+@([a-z0-9-]+\\.)+[a-z]{2,}$", var.smtp_from))
    error_message = "Indica una dirección de correo en el dominio verificado."
  }
}

variable "github_repository" {
  type    = string
  default = "Cotbert2/iso-guia-29110"

  validation {
    condition     = can(regex("^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$", var.github_repository))
    error_message = "Usa el formato propietario/repositorio."
  }
}

variable "github_oidc_provider_arn" {
  description = "ARN del proveedor de GitHub existente en la cuenta. Vacío para crear uno."
  type        = string
  default     = ""
}

variable "instance_type" {
  description = "Tipo de instancia EC2 x86-64."
  type        = string
  default     = "t3.small"
}

variable "ami_id" {
  description = "AMI Ubuntu 24.04 amd64. Vacío para consultar la AMI pública de Canonical."
  type        = string
  default     = ""
}

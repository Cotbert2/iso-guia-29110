# HTTPS front door for the API without owning a domain: the viewer talks HTTPS to
# the default *.cloudfront.net certificate, CloudFront talks plain HTTP to Caddy on
# the instance. Nothing is cached.
resource "aws_cloudfront_distribution" "api" {
  enabled         = true
  is_ipv6_enabled = false
  comment         = "${var.project_name} API"
  price_class     = "PriceClass_100"
  http_version    = "http2"

  origin {
    # The Elastic IP public DNS name. CloudFront needs a DNS name, not an IP address.
    domain_name = aws_eip.api.public_dns
    origin_id   = "ec2-api"

    custom_origin_config {
      http_port                = 80
      https_port               = 443
      origin_protocol_policy   = "http-only"
      origin_ssl_protocols     = ["TLSv1.2"]
      origin_read_timeout      = 60 # default is 30; report sending can be slow. POST/PUT are not retried.
      origin_keepalive_timeout = 5
    }
  }

  default_cache_behavior {
    target_origin_id       = "ec2-api"
    viewer_protocol_policy = "redirect-to-https"
    allowed_methods        = ["GET", "HEAD", "OPTIONS", "PUT", "POST", "PATCH", "DELETE"]
    cached_methods         = ["GET", "HEAD"]
    compress               = false

    # Managed-CachingDisabled
    cache_policy_id = "4135ea2d-6df8-44a3-9df3-4b5a84be39ad"
    # Managed-AllViewer: forwards every viewer header (Authorization, Content-Type,
    # Origin, Access-Control-Request-*), all cookies and all query strings. AWS docs
    # state CloudFront strips Authorization by default and name this policy as one
    # of the ways to forward it.
    origin_request_policy_id = "216adef6-5c7f-47e4-b989-5492eafa07d3"
    # Managed-SecurityHeadersPolicy: adds Strict-Transport-Security (HSTS) and the
    # usual hardening headers to every API response.
    response_headers_policy_id = "67f7725c-6f97-4210-82d7-5512b31e9d03"
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  viewer_certificate {
    cloudfront_default_certificate = true
  }
}

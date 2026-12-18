###############################
# Common defaults/definitions #
###############################

# Checks two given strings for equality.
eq = $(if $(or $(1),$(2)),$(and $(findstring $(1),$(2)),\
                                $(findstring $(2),$(1))),1)




###########
# Aliases #
###########

down: docker.down


test: docker.test


up: docker.up




###################
# Docker commands #
###################

# Stop Docker Compose environment and remove all related containers.
#
# Usage:
#	make docker.down

# The -v flag deletes the database volume along with the containers.
docker.down:
	-docker compose down --rmi=local -v


# Run API tests against Docker Compose environment (starts it if needed).
#
# Usage:
#	make docker.test

docker.test:
	docker compose --profile test run --rm tests


# Run Docker Compose environment.
#
# Usage:
#	make docker.up [( [background=no]
#	                | background=yes [log=(no|yes)] )]

docker.up:
	docker compose up --build \
		$(if $(call eq,$(background),yes),-d,--abort-on-container-failure)
ifeq ($(background),yes)
ifeq ($(log),yes)
	docker compose logs -f
endif
endif




##################
# .PHONY section #
##################

.PHONY: down test up \
        docker.down docker.test docker.up
